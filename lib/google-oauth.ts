import "server-only";
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { StudioError } from "./server-config";

const flowLifetime = 600;
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new StudioError(
      503,
      "Configure the Google OAuth web client ID and secret to enable sign-in.",
    );
  }
  return { clientId, clientSecret };
}

// Host-prefixed cookies prevent sibling domains from setting credentials for the CMS.
export function authCookie(name: string) {
  const secure = process.env.APP_ORIGIN?.trim().startsWith("https://") ?? false;
  return {
    name: (secure ? "__Host-" : "") + "arcadepress-" + name,
    options: { httpOnly: true, sameSite: "lax" as const, secure, path: "/" },
  };
}

function flowProof(
  secret: string,
  purpose: string,
  origin: string,
  flow: string,
) {
  return createHmac("sha256", secret)
    .update([purpose, origin, flow].join("\n"))
    .digest("base64url");
}

export async function googleLoginUrl(origin: string) {
  const { clientId, clientSecret } = googleConfig();
  const verifier = randomBytes(32).toString("base64url");
  const flow = Date.now() + "." + verifier;
  const cookie = authCookie("oauth");
  (await cookies()).set(cookie.name, flow, {
    ...cookie.options,
    maxAge: flowLifetime,
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: origin + "/auth/callback",
    response_type: "code",
    scope: "openid email profile",
    state: flowProof(clientSecret, "state", origin, flow),
    nonce: flowProof(clientSecret, "nonce", origin, flow),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url;
}

export type GoogleIdentity = {
  subject: string;
  email: string;
  name: string;
  authoritativeEmail: boolean;
};

export async function googleCallback(
  origin: string,
  params: URLSearchParams,
): Promise<GoogleIdentity | "expired" | "cancelled" | "denied" | "setup"> {
  const { clientId, clientSecret } = googleConfig();
  const cookie = authCookie("oauth");
  const jar = await cookies();
  const flow = jar.get(cookie.name)?.value ?? "";
  const match = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(flow);
  const state = params.get("state") ?? "";
  if (!match || !/^[A-Za-z0-9_-]{43}$/.test(state)) return "expired";
  const age = Date.now() - Number(match[1]);
  const expected = flowProof(clientSecret, "state", origin, flow);
  if (
    age < 0 ||
    age > flowLifetime * 1000 ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(expected))
  )
    return "expired";

  jar.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
  const code = params.get("code");
  if (!code || code.length > 2048 || params.has("error")) return "cancelled";
  let idToken: string;
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: origin + "/auth/callback",
        code_verifier: match[2],
        code,
      }),
    });
    const result = await response.json();
    if (!response.ok)
      return result.error === "invalid_grant" ? "expired" : "setup";
    if (typeof result.id_token !== "string") return "setup";
    idToken = result.id_token;
  } catch {
    return "setup";
  }
  try {
    const { payload } = await jwtVerify(idToken, googleKeys, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
      requiredClaims: ["sub", "iat", "exp", "nonce", "email", "email_verified"],
      maxTokenAge: flowLifetime,
      clockTolerance: 10,
    });
    if (
      payload.nonce !== flowProof(clientSecret, "nonce", origin, flow) ||
      (payload.azp !== undefined && payload.azp !== clientId) ||
      (Array.isArray(payload.aud) &&
        payload.aud.length > 1 &&
        payload.azp !== clientId)
    )
      return "expired";
    if (
      typeof payload.sub !== "string" ||
      !payload.sub ||
      payload.sub.length > 255 ||
      payload.email_verified !== true ||
      typeof payload.email !== "string" ||
      !payload.email.trim() ||
      payload.email.length > 320
    )
      return "denied";
    const email = payload.email.trim().toLowerCase();
    return {
      subject: payload.sub,
      email,
      name:
        typeof payload.name === "string"
          ? payload.name.trim().slice(0, 200)
          : "",
      // For other email providers the operator pre-binds Google's permanent subject.
      authoritativeEmail:
        email.endsWith("@gmail.com") ||
        (typeof payload.hd === "string" && !!payload.hd),
    };
  } catch {
    return "expired";
  }
}
