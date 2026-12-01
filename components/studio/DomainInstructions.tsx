"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { DomainSetup } from "@/lib/domain-types";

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

const messages = {
  match: "Matches",
  missing: "Record not found",
  mismatch: "Value differs",
  unavailable: "Lookup unavailable",
  unconfigured: "Target needed",
};

const purposes = {
  ownership: "Verify primary hostname",
  traffic: "Route primary hostname",
  redirect: "Route redirect hostname",
};

export function DomainInstructions({ setup }: { setup: DomainSetup }) {
  const { binding, records, checks } = setup;
  if (!binding) return null;
  const results = checks?.recordResults ?? [];
  return (
    <section className="domain-instructions" aria-label="DNS setup instructions">
      <h3>Hosting setup</h3>
      <p>Add <strong>{binding.hostname}</strong> to the hosting project that serves this CMS. Enable HTTPS for the primary hostname.</p>
      {binding.redirect && (
        <div className="dns-record">
          <div className="dns-record-heading"><strong>308</strong><span>Permanent redirect at your host</span></div>
          <dl>
            <CopyValue label="From hostname" value={binding.redirect.hostname} />
            <CopyValue label="Destination" value={"https://" + binding.hostname} />
          </dl>
          <p className="domain-note">
            Add the redirect hostname to the same hosting project with HTTPS. Set a permanent redirect that preserves the path and query string.
          </p>
        </div>
      )}
      <h3>DNS records</h3>
      <p>
        Publish these records with the DNS provider for the domain, then select <strong>Check DNS</strong>.
        Keep the ownership TXT record in place after verification.
      </p>
      {records.map((record, index) => {
        const result = results[index];
        return (
          <div className="dns-record" key={[record.name, record.type, record.value].join("|")}>
            <div className="dns-record-heading">
              <strong>{record.type}</strong>
              <span>{purposes[record.purpose]}</span>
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
        Record names are shown in full. If your DNS provider appends the zone name, enter only the part
        before it. For the zone root, use @ if your provider requires it.
      </p>
      {!binding.recordValue && (
        <p className="domain-note">Edit the domain to add the primary hosting target when your host supplies it.</p>
      )}
      {results.some((result) => result === "missing" || result === "mismatch") && (
        <p className="domain-note">Compare the records at your DNS provider with the values above. After your changes propagate, check DNS again.</p>
      )}
      {results.includes("unavailable") && (
        <p className="domain-note">The DNS resolver could not complete every lookup. Try again later.</p>
      )}
      {binding.redirect && (
        <p className="domain-note">To test the HTTP redirect, open https://{binding.redirect.hostname} and confirm it lands on the primary hostname.</p>
      )}
    </section>
  );
}
