import "server-only";
import type { AdminUser } from "./admin-session";
import type { GoogleIdentity } from "./google-oauth";
import { localDatabase } from "./local-store";
import { localAdminEmail } from "./server-config";

export function readSession(hash: string): AdminUser | null {
  const email = localAdminEmail();
  if (!email) return null;
  const row = localDatabase().prepare(
    `SELECT a.google_sub AS id, a.name FROM local_admin_sessions s
       JOIN local_google_admins a ON a.email = s.email
      WHERE s.token_hash = ? AND s.email = ? AND s.expires_at > unixepoch()`,
  ).get(hash, email);
  return row ? { id: String(row.id), name: String(row.name) || email, email } : null;
}

export function issueSession(
  identity: GoogleIdentity,
  previous: string | null,
  hash: string,
  lifetime: number,
) {
  const email = localAdminEmail();
  if (!email || identity.email !== email) return false;
  const db = localDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    // Only an authoritative verified email can establish the permanent subject binding.
    if (identity.authoritativeEmail) {
      db.prepare("INSERT OR IGNORE INTO local_google_admins(email, google_sub, name) VALUES (?, ?, ?)")
        .run(email, identity.subject, identity.name);
    }
    const claimed = db.prepare("UPDATE local_google_admins SET name = ? WHERE email = ? AND google_sub = ?")
      .run(identity.name, email, identity.subject);
    if (!claimed.changes) {
      db.exec("ROLLBACK");
      return false;
    }
    db.prepare("DELETE FROM local_admin_sessions WHERE token_hash = ? OR expires_at <= unixepoch()").run(previous);
    db.prepare("INSERT INTO local_admin_sessions(token_hash, email, expires_at) VALUES (?, ?, unixepoch() + ?)")
      .run(hash, email, lifetime);
    db.exec("COMMIT");
    return true;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function revokeSession(hash: string) {
  localDatabase().prepare("DELETE FROM local_admin_sessions WHERE token_hash = ?").run(hash);
}
