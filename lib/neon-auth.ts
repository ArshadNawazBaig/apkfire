import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { authCookie, type GoogleIdentity } from "./google-oauth";
import { neonPool } from "./neon";

const sessionLifetime = 7 * 24 * 60 * 60;

function tokenHash(value: string | undefined) {
  if (!value || !/^[a-zA-Z0-9_-]{43}$/.test(value)) return null;
  return createHash("sha256").update(value).digest("hex");
}

export async function getAdminUser(): Promise<{
  id: string;
  email: string;
  name: string;
} | null> {
  const hash = tokenHash(
    (await cookies()).get(authCookie("session").name)?.value,
  );
  if (!hash) return null;
  const { rows } = await neonPool().query<{
    id: string;
    email: string;
    name: string;
  }>(
    `select a.id, a.email, coalesce(nullif(a.name, ''), a.email) as name
       from private.studio_sessions s
       join private.studio_admins a on a.id = s.owner_id
      where s.token_hash = $1 and s.expires_at > now() and a.enabled`,
    [hash],
  );
  return rows[0] ?? null;
}

export async function startAdminSession(identity: GoogleIdentity) {
  const jar = await cookies();
  const cookie = authCookie("session");
  const previous = tokenHash(jar.get(cookie.name)?.value);
  const token = randomBytes(32).toString("base64url");
  // Claim and pin an allowlisted identity and issue its session in the same statement.
  try {
    const result = await neonPool().query(
      `with admin as (
         update private.studio_admins set google_sub = $2, name = $3
         where email = $1 and enabled and (google_sub = $2 or (google_sub is null and $4))
         returning id
       ), retired as (
         delete from private.studio_sessions
         where (token_hash = $5 or expires_at <= now()) and exists (select 1 from admin)
       )
       insert into private.studio_sessions(token_hash, owner_id, expires_at)
       select $6, id, now() + $7 * interval '1 second' from admin`,
      [
        identity.email,
        identity.subject,
        identity.name,
        identity.authoritativeEmail,
        previous,
        tokenHash(token),
        sessionLifetime,
      ],
    );
    if (result.rowCount !== 1) return false;
  } catch (error) {
    // A subject already bound to another owner cannot acquire a second account.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23505"
    )
      return false;
    throw error;
  }
  jar.set(cookie.name, token, { ...cookie.options, maxAge: sessionLifetime });
  return true;
}

export async function endAdminSession() {
  const jar = await cookies();
  const cookie = authCookie("session");
  const hash = tokenHash(jar.get(cookie.name)?.value);
  if (hash) {
    await neonPool().query(
      "delete from private.studio_sessions where token_hash = $1",
      [hash],
    );
  }
  jar.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
}
