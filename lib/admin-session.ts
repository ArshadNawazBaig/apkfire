import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { authCookie, type GoogleIdentity } from "./google-oauth";
import { neonConfigured } from "./server-config";
import * as neonSessions from "./neon-auth";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  isSuperAdmin?: boolean;
}

const sessionLifetime = 7 * 24 * 60 * 60;

function sessionStore() {
  return neonConfigured() ? neonSessions : import("./local-auth");
}

function tokenHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function cookieHash(value: string | undefined) {
  return value && /^[a-zA-Z0-9_-]{43}$/.test(value) ? tokenHash(value) : null;
}

export async function getAdminSessionHash() {
  return cookieHash((await cookies()).get(authCookie("session").name)?.value);
}

export async function getAdminUser(): Promise<AdminUser | null> {
  const hash = await getAdminSessionHash();
  return hash ? (await sessionStore()).readSession(hash) : null;
}

export async function startAdminSession(identity: GoogleIdentity) {
  const jar = await cookies();
  const cookie = authCookie("session");
  const previous = cookieHash(jar.get(cookie.name)?.value);
  const token = randomBytes(32).toString("base64url");
  const store = await sessionStore();
  if (!(await store.issueSession(identity, previous, tokenHash(token), sessionLifetime))) return false;
  jar.set(cookie.name, token, { ...cookie.options, maxAge: sessionLifetime });
  return true;
}

export async function endAdminSession() {
  const jar = await cookies();
  const cookie = authCookie("session");
  const hash = cookieHash(jar.get(cookie.name)?.value);
  if (hash) await (await sessionStore()).revokeSession(hash);
  jar.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
}
