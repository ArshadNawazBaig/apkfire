import "server-only";
import type { AdminUser } from "./admin-session";
import type { GoogleIdentity } from "./google-oauth";
import { neonPool } from "./neon";

export async function readSession(hash: string): Promise<AdminUser | null> {
  const { rows } = await neonPool().query<AdminUser>(
    `select a.id, a.email, coalesce(nullif(a.name, ''), a.email) as name,
            (a.is_super_admin and nullif(a.google_sub, '') is not null) as "isSuperAdmin"
       from private.studio_sessions s
       join private.studio_admins a on a.id = s.owner_id
      where s.token_hash = $1 and s.expires_at > now() and a.enabled`,
    [hash],
  );
  return rows[0] ?? null;
}

export async function issueSession(
  identity: GoogleIdentity,
  previous: string | null,
  hash: string,
  lifetime: number,
) {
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
        hash,
        lifetime,
      ],
    );
    return result.rowCount === 1;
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
}

export async function revokeSession(hash: string) {
  await neonPool().query("delete from private.studio_sessions where token_hash = $1", [hash]);
}
