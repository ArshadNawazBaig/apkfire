import "server-only";
import { neonConfigured, StudioError } from "./server-config";

export type CaptchaVersion = "v2" | "v3";
export function captchaConfig(version: CaptchaVersion) {
  if (!neonConfigured()) return null;
  const key =
    version === "v2"
      ? process.env.RECAPTCHA_V2_SITE_KEY
      : process.env.RECAPTCHA_V3_SITE_KEY;
  const secret =
    version === "v2"
      ? process.env.RECAPTCHA_V2_SECRET_KEY
      : process.env.RECAPTCHA_V3_SECRET_KEY;
  return key?.trim() && secret?.trim()
    ? { key: key.trim(), secret: secret.trim() }
    : null;
}
export async function verifyCaptcha(
  version: CaptchaVersion,
  token: unknown,
  hostname: string
) {
  const config = captchaConfig(version);
  if (!config)
    throw new StudioError(
      503,
      "Verification is unavailable. Contact the website editor."
    );
  if (typeof token !== "string" || token.length < 1 || token.length > 8192)
    throw new StudioError(400, "Complete verification and try again.");
  let result;
  try {
    const response = await fetch(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({ secret: config.secret, response: token }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!response.ok) throw new Error();
    result = await response.json();
  } catch {
    throw new StudioError(503, "Verification is temporarily unavailable.");
  }
  if (
    result?.success !== true ||
    result.hostname !== hostname ||
    result["error-codes"]?.length ||
    (version === "v3" &&
      (result.action !== "reader_report" ||
        typeof result.score !== "number" ||
        result.score < 0.5))
  )
    throw new StudioError(403, "Verification failed. Try again.");
}
