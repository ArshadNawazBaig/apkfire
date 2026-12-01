import { z } from "zod";
import { getAdminSessionHash } from "@/lib/admin-session";
import { databaseError, neonPool } from "@/lib/neon";
import {
  authorizeRequest,
  errorResponse,
  neonConfigured,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import type { AdminAccessUser } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const changeSchema = z.strictObject({
  action: z.enum(["approve", "enable", "disable"]),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
});
type Action = z.infer<typeof changeSchema>["action"] | "list";

async function sessionHash(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const requireOrigin = request.method !== "GET" || request.headers.has("origin")
    || site === "cross-site" || site === "same-site";
  authorizeRequest(request, requireOrigin);
  if (!neonConfigured()) {
    throw new StudioError(403, "User access management requires a connected workspace.");
  }
  const hash = await getAdminSessionHash();
  if (!hash) throw new StudioError(401, "Sign in with Google to continue.");
  return hash;
}

async function adminAccess(hash: string, action: Action, email: string | null) {
  try {
    const { rows } = await neonPool().query<AdminAccessUser>(
      `select account_email as email, account_name as name, access_enabled as enabled,
              super_admin as "isSuperAdmin"
       from private.studio_admin_access($1, $2, $3)`,
      [hash, action, email],
    );
    return Response.json({ users: rows }, { headers: privateHeaders });
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "28000") throw new StudioError(401, "Sign in with Google to continue.");
    if (code === "42501") throw new StudioError(403, "This account cannot perform that access request.");
    if (code === "P0002") throw new StudioError(404, "This email is no longer on the access list.");
    if (code === "22023") throw new StudioError(400, "Enter a valid email and access action.");
    throw databaseError(error);
  }
}

export async function GET(request: Request) {
  try {
    return await adminAccess(await sessionHash(request), "list", null);
  } catch (error) {
    return errorResponse(error, "/api/admin-users");
  }
}

export async function POST(request: Request) {
  try {
    const hash = await sessionHash(request);
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new StudioError(415, "Send the access change as JSON.");
    const bytes = await readLimited(request, 2048);
    let input: unknown;
    try {
      input = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new StudioError(400, "The access change could not be read.");
    }
    const { action, email } = changeSchema.parse(input);
    return await adminAccess(hash, action, email);
  } catch (error) {
    return errorResponse(error, "/api/admin-users");
  }
}
