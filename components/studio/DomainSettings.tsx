"use client";
import { useUnsavedChanges } from "@/components/content/useUnsavedChanges";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import type { Site } from "@/lib/types";
import type { DomainSetup } from "@/lib/domain-types";
import { Dropdown } from "@/components/ui/Dropdown";
import { Dialog } from "./UI";

type Binding = NonNullable<DomainSetup["binding"]>;
type Draft = Pick<Binding, "hostname" | "recordType" | "recordValue">;
type DomainAction = "save" | "verify" | "disconnect";
const emptyDraft: Draft = {
  hostname: "",
  recordType: "CNAME",
  recordValue: "",
};
const recordOptions = [
  { value: "CNAME", label: "CNAME · Hostname" },
  { value: "A", label: "A · IPv4 address" },
  { value: "AAAA", label: "AAAA · IPv6 address" },
];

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

function CopyValue({ label, value }: { label: string; value: string }) {
  const code = useRef<HTMLElement>(null);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 3000);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied");
    } catch {
      if (!code.current) return;
      const range = document.createRange();
      range.selectNodeContents(code.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setFeedback("Text selected. Use Copy in your browser.");
    }
  }
  return (
    <div className="dns-value">
      <dt>{label}</dt>
      <dd>
        <code ref={code}>{value}</code>
        <button
          type="button"
          className="icon-button"
          onClick={copy}
          title={`Copy ${label.toLowerCase()}`}
          aria-label={`Copy ${label.toLowerCase()} ${value}`}
        >
          {feedback === "Copied" ? <Check size={15} /> : <Copy size={15} />}
        </button>
      </dd>
      {feedback && (
        <dd className="dns-copy-feedback" role="status">
          {feedback}
        </dd>
      )}
    </div>
  );
}

function DnsRecords({ setup }: { setup: DomainSetup }) {
  const { binding, records, checks } = setup;
  if (!binding) return null;
  const messages = {
    match: "Matches",
    missing: "Record not found",
    mismatch: "Value differs",
    unavailable: "Lookup unavailable",
    unconfigured: "Target needed",
  };
  return (
    <section
      className="domain-instructions"
      aria-label="DNS setup instructions"
    >
      <h3>Hosting and DNS</h3>
      <p>
        Add <strong>{binding.hostname}</strong> as a custom domain on the
        hosting project that runs this CMS and enable HTTPS there. Publish these
        records with your DNS provider.
      </p>
      {records.map((record) => {
        const result =
          record.type === "TXT" ? checks?.ownership : checks?.traffic;
        return (
          <div className="dns-record" key={record.type}>
            <div className="dns-record-heading">
              <strong>{record.type}</strong>
              <span>
                {record.type === "TXT" ? "Verify ownership" : "Route traffic"}
              </span>
              {result && <small>{messages[result]}</small>}
            </div>
            <dl>
              <CopyValue label="Record name" value={record.name} />
              <CopyValue label="Value" value={record.value} />
            </dl>
          </div>
        );
      })}
      <p className="domain-note">
        Record names are shown in full. If your DNS editor appends the zone
        name, enter just the part before it. Use @ for the zone root if your
        provider specifies it.
      </p>
      {!binding.recordValue && (
        <p className="domain-note">
          To finish routing, edit the domain and enter the DNS target supplied
          by your hosting provider.
        </p>
      )}
      {checks &&
        [checks.ownership, checks.traffic].some(
          (result) => result === "missing" || result === "mismatch",
        ) && (
          <p className="domain-note">
            Compare the published records with the values above. After DNS
            changes have propagated, check again.
          </p>
        )}
      {checks && [checks.ownership, checks.traffic].includes("unavailable") && (
        <p className="domain-note">
          The DNS resolver could not complete this check. Try again later.
        </p>
      )}
    </section>
  );
}

function DomainForm({
  draft,
  setDraft,
  binding,
  busy,
  onSave,
  onCancel,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  binding: Binding | null;
  busy: boolean;
  onSave: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const changed =
    !binding ||
    binding.hostname !== draft.hostname.trim() ||
    binding.recordType !== draft.recordType ||
    binding.recordValue !== draft.recordValue.trim();
  return (
    <form className="studio-form domain-form" onSubmit={onSave}>
      <label>
        Custom hostname
        <input
          required
          maxLength={253}
          disabled={busy}
          value={draft.hostname}
          onChange={(e) => setDraft({ ...draft, hostname: e.target.value })}
          placeholder="games.example.com"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
        />
        <small>Enter the exact domain or subdomain readers will visit.</small>
      </label>
      <div className="form-cols domain-routing-fields">
        <label>
          DNS record type
          <Dropdown
            value={draft.recordType}
            aria-label="DNS record type"
            options={recordOptions}
            disabled={busy}
            onValueChange={(type) =>
              setDraft({
                ...draft,
                recordType: type as Draft["recordType"],
                recordValue: "",
              })
            }
          />
        </label>
        <label>
          Hosting target
          <input
            maxLength={253}
            value={draft.recordValue}
            disabled={busy}
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            onChange={(e) =>
              setDraft({ ...draft, recordValue: e.target.value })
            }
            placeholder={
              draft.recordType === "A"
                ? "IPv4 address"
                : draft.recordType === "AAAA"
                  ? "IPv6 address"
                  : "Target hostname"
            }
          />
        </label>
      </div>
      <p className="domain-note">
        Use the record type and target assigned by your host. You can save the
        hostname now and add the target later.
      </p>
      <div className="domain-actions">
        <button
          type="submit"
          className="btn primary"
          disabled={busy || !changed || !draft.hostname.trim()}
        >
          {busy ? "Saving…" : binding ? "Save domain changes" : "Add domain"}
        </button>
        {binding && (
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function DomainSettings({ site }: { site: Site }) {
  const [setup, setSetup] = useState<DomainSetup | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"save" | "disconnect" | null>(null);
  const [pending, setPending] = useState<"load" | DomainAction | null>("load");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const inFlight = useRef(false);
  const binding = setup?.binding;
  const original = binding ?? emptyDraft;
  const changed = Boolean(setup && (editing || !binding) && (
    draft.hostname !== original.hostname ||
    draft.recordType !== original.recordType ||
    draft.recordValue !== original.recordValue
  ));
  useUnsavedChanges(changed || Boolean(pending && pending !== "load"), inFlight);
  useEffect(() => {
    const abort = new AbortController();
    setPending("load");
    setError("");
    setNotice("");
    setEditing(false);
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
                hostname: draft.hostname.trim(),
                recordType: draft.recordType,
                recordValue: draft.recordValue.trim(),
              }
            : {}),
        }),
      });
      setSetup(next);
      setDraft(emptyDraft);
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
    if (binding?.verifiedAt) setConfirm("save");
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
            {binding.verifiedAt ? "DNS verified" : "Pending verification"}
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
                      setDraft({
                        hostname: binding.hostname,
                        recordType: binding.recordType,
                        recordValue: binding.recordValue,
                      });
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
                <DnsRecords setup={setup} />
              </>
            ) : (
              <DomainForm
                binding={binding ?? null}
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
