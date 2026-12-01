"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";
import { loadAdminUsers, updateAdminAccess, type AccessAction } from "@/lib/client";
import type { AdminAccessUser } from "@/lib/types";
import { ScreenHeading } from "./UI";
import "@/styles/user-access.css";

export function UserAccess() {
  const [users, setUsers] = useState<AdminAccessUser[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadAdminUsers(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setUsers(result.users);
      })
      .catch((issue: Error) => {
        if (!controller.signal.aborted) setError(issue.message);
      });
    return () => controller.abort();
  }, [attempt]);

  async function changeAccess(action: AccessAction, address: string) {
    if (busy || !users) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await updateAdminAccess(action, address);
      setUsers(result.users);
      const enabled = result.users.find((user) => user.email === address)?.enabled;
      if (action === "approve") {
        setEmail("");
        setNotice(enabled
          ? `Sign-in approved for ${address}.`
          : `Access for ${address} is disabled. Choose Restore access to enable sign-in.`);
      } else {
        setNotice(enabled ? `Access restored for ${address}.` : `Access disabled for ${address}.`);
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Access could not be updated. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function approve(event: FormEvent) {
    event.preventDefault();
    void changeAccess("approve", email.trim().toLowerCase());
  }

  return (
    <>
      <ScreenHeading title="User access" description="Each approved Google account gets a separate workspace to create and manage its own websites." />
      <div className="access-panels">
        <section className="studio-panel settings-card" aria-labelledby="approve-email-heading">
          <div className="panel-title"><h2 id="approve-email-heading">Approve an email</h2></div>
          <form onSubmit={approve} className="studio-form access-form">
            <label>
              Gmail or Google Workspace email
              <input
                type="email"
                required
                maxLength={320}
                autoComplete="off"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={busy || !users}
              />
            </label>
            <button className="btn primary" disabled={busy || !users}>
              <UserPlus size={16} aria-hidden /> Approve email
            </button>
          </form>
        </section>
        {error && <p role="alert" className="form-error">{error}</p>}
        {notice && <p role="status" className="access-notice">{notice}</p>}
        <section className="studio-panel settings-card" aria-labelledby="access-list-heading">
          <div className="panel-title"><h2 id="access-list-heading">Accounts</h2></div>
          {!users ? (
            <div className="access-list-state">
              {error ? (
                <button type="button" className="btn secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Try again</button>
              ) : <p role="status">Loading accounts…</p>}
            </div>
          ) : (
            <ul className="access-list" aria-busy={busy}>
              {users.map((user) => (
                <li key={user.email}>
                  <div className="access-identity">
                    <strong>{user.email}</strong>
                    {user.name && <small>{user.name}</small>}
                  </div>
                  {user.isSuperAdmin ? (
                    <span className="access-owner"><ShieldCheck size={15} aria-hidden /> Super admin</span>
                  ) : (
                    <>
                      <span className="access-state" data-enabled={user.enabled}>{user.enabled ? "Approved" : "Disabled"}</span>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={busy}
                        aria-label={`${user.enabled ? "Disable" : "Restore"} access for ${user.email}`}
                        onClick={() => void changeAccess(user.enabled ? "disable" : "enable", user.email)}
                      >
                        {user.enabled ? "Disable access" : "Restore access"}
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="access-hint">Disabling access signs the user out and preserves their websites for later.</p>
        </section>
      </div>
    </>
  );
}
