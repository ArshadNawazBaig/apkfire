import "server-only";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";

export class StudioError extends Error {
  constructor(
    public status: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export function neonConfig() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    const origin = configuredOrigin();
    if (
      (origin && !loopback(origin.hostname)) ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
    ) {
      throw new StudioError(
        503,
        "Set DATABASE_URL to connect the workspace to Neon.",
      );
    }
    return null;
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new StudioError(
      503,
      "Set DATABASE_URL to a PostgreSQL connection string.",
    );
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    throw new StudioError(
      503,
      "Set DATABASE_URL to a PostgreSQL connection string.",
    );
  }
  const sslMode = url.searchParams.get("sslmode");
  if (
    !loopback(url.hostname) &&
    sslMode !== null &&
    !["require", "verify-ca", "verify-full"].includes(sslMode)
  ) {
    throw new StudioError(503, "Enable TLS in the Neon connection string.");
  }
  return { connectionString };
}

export function neonConfigured() {
  return neonConfig() !== null;
}

export function localAdminEmail() {
  const email = process.env.LOCAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new StudioError(503, "Set LOCAL_ADMIN_EMAIL to your Google administrator email.");
  return email;
}

export function googleSignInEnabled() {
  return neonConfigured() || localAdminEmail() !== null;
}

// Localhost and its numeric addresses have separate cookie jars. Start the
// browser flow on the hostname registered with Google.
export function localLoginOrigin(headers: Headers) {
  const origin = configuredOrigin();
  if (!origin || !loopback(origin.hostname) || !googleSignInEnabled()) return null;
  checkLocalHost(headers);
  return origin.host !== headers.get("host")?.toLowerCase() ? origin.origin : null;
}

export function loopback(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname.toLowerCase());
}

function requestHostOrigin(headers: Headers, scheme: string) {
  const host = headers.get("host");
  if (!host || !/^(?:\[[\da-f:]+\]|[\w.-]+)(?::\d{1,5})?$/i.test(host)) {
    throw new StudioError(403, "Unrecognized workspace host.");
  }
  try {
    return new URL(scheme + "//" + host);
  } catch {
    throw new StudioError(403, "Unrecognized workspace host.");
  }
}

export function checkLocalHost(headers: Headers) {
  const host = requestHostOrigin(headers, "http:");
  if (!loopback(host.hostname))
    throw new StudioError(403, "Open this local workspace on localhost.");
  const forwarded = headers.get("x-forwarded-host");
  if (forwarded && forwarded !== host.host)
    throw new StudioError(403, "Open this local workspace directly.");
}

function configuredOrigin() {
  const configured = process.env.APP_ORIGIN?.trim();
  if (!configured) return null;
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new StudioError(503, "Set APP_ORIGIN to the workspace origin.");
  }
  if (
    url.username ||
    url.password ||
    url.origin !== configured.replace(/\/$/, "") ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && loopback(url.hostname)))
  ) {
    throw new StudioError(
      503,
      "Use an HTTPS APP_ORIGIN or a local development origin.",
    );
  }
  return url;
}

export function appOrigin(request: Request) {
  const configured = configuredOrigin();
  if (configured) return configured.origin;
  checkLocalHost(request.headers);
  return requestHostOrigin(request.headers, new URL(request.url).protocol)
    .origin;
}

export function authorizeRequest(request: Request, write = false) {
  if (!neonConfigured()) checkLocalHost(request.headers);
  const origin = appOrigin(request);
  const host = requestHostOrigin(request.headers, new URL(origin).protocol);
  if (host.origin !== origin)
    throw new StudioError(
      403,
      "Open this workspace at its configured address.",
    );
  if (
    write &&
    (request.headers.get("origin") !== origin ||
      request.headers.get("sec-fetch-site") === "cross-site")
  ) {
    throw new StudioError(403, "Open the workspace in this tab and try again.");
  }
}

export async function readLimited(request: Request, limit: number) {
  if (
    (Number(request.headers.get("content-length")) || 0) > limit ||
    !request.body
  ) {
    throw new StudioError(413, "The request exceeds the size limit.");
  }
  const stream = request.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await stream.cancel();
        throw new StudioError(413, "The request exceeds the size limit.");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    stream.releaseLock();
  }
  return Buffer.concat(chunks);
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export function errorResponse(error: unknown, route?: string) {
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return Response.json(
      {
        error:
          issue.message +
          (issue.path.length ? " (" + issue.path.join(".") + ")" : ""),
      },
      { status: 400, headers: privateHeaders },
    );
  }
  const status = error instanceof StudioError ? error.status : 500;
  const headers = new Headers(privateHeaders);
  if (status === 429) headers.set("Retry-After", "600");
  if (status >= 500) {
    const requestId = randomUUID();
    headers.set("X-Request-Id", requestId);
    const cause = error instanceof Error && error.cause ? error.cause : error;
    const code = cause instanceof Error && "code" in cause && typeof cause.code === "string"
      ? cause.code : undefined;
    // User input and provider errors can contain private data. Log stable codes and route templates.
    console.error(JSON.stringify({
      event: "studio_request_failed",
      requestId,
      route,
      status,
      code: code && /^(?:[0-9A-Z]{5}|E(?:CONNRESET|CONNREFUSED|NOTFOUND|TIMEDOUT|PIPE)|SQLITE_(?:BUSY|READONLY|FULL))$/.test(code)
        ? code : undefined,
    }));
  }
  return Response.json({
    error: error instanceof StudioError ? error.message :
      "The workspace could not complete this request. Check the server configuration and try again.",
  }, { status, headers });
}
