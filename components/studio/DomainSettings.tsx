"use client";
import { useUnsavedChanges } from "@/components/content/useUnsavedChanges";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ExternalLink,
  Globe2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import type { Site } from "@/lib/types";
import type { DomainSetup } from "@/lib/domain-types";
import { DomainRoutingForm, domainDraft, primaryRoutingChanged } from "./DomainRoutingForm";
import { DomainInstructions } from "./DomainInstructions";
import { Dialog } from "./UI";

type DomainAction = "save" | "verify" | "disconnect";

async function domainRequest(
  url: string,
  init?: RequestInit,
): Promise<DomainSetup> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "same-origin",
    ...init,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      data?.error || "Could not load the domain configuration. Try again.",
    );
  return data;
}

export function DomainSettings({ site }: { site: Site }) {
  const [setup, setSetup] = useState<DomainSetup | null>(null);
  const [draft, setDraft] = useState(() => domainDraft());
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"save" | "disconnect" | null>(null);
  const [pending, setPending] = useState<"load" | DomainAction | null>("load");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const inFlight = useRef(false);
  const binding = setup?.binding;
  const original = domainDraft(binding);
  const primaryChanged = primaryRoutingChanged(draft, original);
  const changed = Boolean(setup && (editing || !binding) && JSON.stringify(draft) !== JSON.stringify(original));
  useUnsavedChanges(changed || Boolean(pending && pending !== "load"), inFlight);
  useEffect(() => {
    const abort = new AbortController();
    setPending("load");
    setError("");
    setNotice("");
    setEditing(false);
    setSetup(null);
    setDraft(domainDraft());
    domainRequest("/api/domains?" + new URLSearchParams({ siteId: site.id }), {
      signal: abort.signal,
    })
      .then((next) => {
        if (!abort.signal.aborted) setSetup(next);
      })
      .catch((err: Error) => {
        if (!abort.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setPending(null);
      });
    return () => abort.abort();
  }, [site.id, reload]);

  async function change(action: DomainAction) {
    if (inFlight.current || !setup) return;
    inFlight.current = true;
    setPending(action);
    setError("");
    setNotice("");
    setConfirm(null);
    try {
      const next = await domainRequest("/api/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          siteId: site.id,
          expectedRevision: binding?.revision ?? null,
          ...(action === "save"
            ? {
                ...draft,
                hostname: draft.hostname.trim(),
                recordValue: draft.recordValue.trim(),
              }
            : {}),
        }),
      });
      setSetup(next);
      setDraft(domainDraft());
      setEditing(false);
      setNotice(
        action === "disconnect"
          ? "Domain disconnected."
          : action === "save"
            ? "Domain configuration saved."
            : "DNS check complete.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The domain configuration could not be updated.",
      );
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (binding?.verifiedAt && primaryChanged) setConfirm("save");
    else void change("save");
  }

  return (
    <section
      className="studio-panel settings-card domain-panel"
      aria-label={`Custom domain for ${site.name}`}
    >
      <div className="panel-title">
        <h2>Custom domain</h2>
        {binding && (
          <span
            className={
              "domain-status" + (binding.verifiedAt ? " verified" : "")
            }
          >
            {binding.verifiedAt ? "Primary DNS verified" : "Primary DNS pending"}
          </span>
        )}
      </div>
      <div className="domain-body" aria-busy={pending !== null}>
        {pending === "load" && <p role="status">Loading domain settings…</p>}
        {pending !== "load" && setup && (
          <>
            {binding && !editing ? (
              <>
                <div className="domain-summary">
                  <Globe2 size={20} aria-hidden />
                  <div>
                    <strong>{binding.hostname}</strong>
                    {binding.checkedAt && (
                      <small>
                        Last checked{" "}
                        {new Date(binding.checkedAt).toLocaleString()}
                      </small>
                    )}
                  </div>
                  {binding.verifiedAt && setup.mode === "connected" && (
                    <a
                      className="btn secondary"
                      href={`https://${binding.hostname}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open website <ExternalLink size={14} />
                    </a>
                  )}
                </div>
                <div className="domain-actions">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={!!pending}
                    onClick={() => change("verify")}
                  >
                    <RefreshCw size={15} />
                    {pending === "verify" ? "Checking…" : "Check DNS"}
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!pending}
                    onClick={() => {
                      setError("");
                      setNotice("");
                      setDraft(domainDraft(binding));
                      setEditing(true);
                    }}
                  >
                    <Pencil size={15} /> Edit domain
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!pending}
                    onClick={() => setConfirm("disconnect")}
                  >
                    Disconnect
                  </button>
                </div>
                <DomainInstructions setup={setup} />
              </>
            ) : (
              <DomainRoutingForm
                existing={!!binding}
                changed={changed}
                draft={draft}
                setDraft={setDraft}
                busy={pending === "save"}
                onSave={submit}
                onCancel={() => {
                  setError("");
                  setEditing(false);
                }}
              />
            )}
            {setup.mode === "local" && (
              <p className="domain-note domain-local">
                This configuration lives in your local workspace. After
                importing this site into Neon, publish the TXT record shown in
                that workspace and check DNS again.
              </p>
            )}
          </>
        )}
        {error && (
          <div className="domain-error">
            <p className="form-error" role="alert">
              {error}
            </p>
            <button
              type="button"
              className="btn secondary"
              disabled={!!pending}
              onClick={() => setReload((v) => v + 1)}
            >
              Reload configuration
            </button>
          </div>
        )}
        {notice && (
          <p className="domain-notice" role="status">
            {notice}
          </p>
        )}
      </div>
      {confirm && binding && (
        <Dialog
          title={
            confirm === "disconnect"
              ? "Disconnect domain?"
              : "Change verified domain?"
          }
          onClose={() => setConfirm(null)}
        >
          <p className="dialog-desc">
            {confirm === "disconnect" ? (
              <>
                Disconnect <strong>{binding.hostname}</strong> from {site.name}?
                You can reconnect it by verifying it again.
              </>
            ) : (
              <>
                Saving these changes removes the current verification for{" "}
                <strong>{binding.hostname}</strong>. Check the new DNS settings
                to activate the updated configuration.
              </>
            )}
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              autoFocus
              onClick={() => setConfirm(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={
                "btn " + (confirm === "disconnect" ? "danger" : "primary")
              }
              onClick={() => change(confirm)}
            >
              {confirm === "disconnect"
                ? "Disconnect domain"
                : "Save domain changes"}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
