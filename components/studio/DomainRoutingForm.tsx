"use client";
import type { FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import { maxAdditionalRecords, sameAddressSet, type DomainRecordType, type DomainSettings } from "@/lib/domain-types";

type DomainDraft = Required<DomainSettings>;

export function domainDraft(binding?: DomainSettings | null): DomainDraft {
  return {
    hostname: binding?.hostname ?? "",
    recordType: binding?.recordType ?? "A",
    recordValue: binding?.recordValue ?? "",
    additionalRecords: binding?.additionalRecords ?? [],
    redirect: binding?.redirect ?? null,
  };
}

export function primaryRoutingChanged(draft: DomainDraft, saved: DomainDraft) {
  return draft.hostname.trim() !== saved.hostname ||
    draft.recordType !== saved.recordType ||
    draft.recordValue.trim() !== saved.recordValue ||
    !sameAddressSet(draft.additionalRecords, saved.additionalRecords);
}

const addresses = [
  { value: "A", label: "A · IPv4 address" },
  { value: "AAAA", label: "AAAA · IPv6 address" },
];
const recordTypes = [...addresses, { value: "CNAME", label: "CNAME · Hostname" }];
const placeholders = { A: "IPv4 address", AAAA: "IPv6 address", CNAME: "Target hostname" };

function HostnameField({ name, value, placeholder, disabled, onChange }: {
  name: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {name}
      <input required maxLength={253} disabled={disabled}
        autoCapitalize="none" autoComplete="off" spellCheck={false}
        value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function RoutingFields({ type, value, busy, required, addressesOnly = false, extraLabel, onType, onValue, onRemove }: {
  type: DomainRecordType;
  value: string;
  busy: boolean;
  required: boolean;
  addressesOnly?: boolean;
  extraLabel?: string;
  onType: (type: DomainRecordType) => void;
  onValue: (value: string) => void;
  onRemove?: () => void;
}) {
  const suffix = extraLabel ? " (" + extraLabel + ")" : "";
  return (
    <div className={"domain-routing-fields" + (onRemove ? " domain-removable" : "")}>
      <label>
        DNS record type
        <Dropdown value={type} options={addressesOnly ? addresses : recordTypes}
          aria-label={"DNS record type" + suffix} disabled={busy}
          onValueChange={(value) => onType(value as DomainRecordType)} />
      </label>
      <label>
        Hosting target
        <input value={value} required={required} disabled={busy} maxLength={253}
          aria-label={"Hosting target" + suffix} placeholder={placeholders[type]}
          autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={(event) => onValue(event.target.value)} />
      </label>
      {onRemove && (
        <button className="icon-button" type="button" aria-label={"Remove " + extraLabel}
          title={"Remove " + extraLabel} onClick={onRemove} disabled={busy}>
          <Trash2 size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}

export function DomainRoutingForm({ draft, setDraft, existing, changed, busy, onSave, onCancel }: {
  draft: DomainDraft;
  setDraft: (draft: DomainDraft) => void;
  existing: boolean;
  changed: boolean;
  busy: boolean;
  onSave: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const { additionalRecords, redirect } = draft;
  function updateAddress(index: number, changes: Partial<DomainDraft["additionalRecords"][number]>) {
    setDraft({ ...draft, additionalRecords: additionalRecords.map((record, i) => i === index ? { ...record, ...changes } : record) });
  }
  function toggleRedirect(enabled: boolean) {
    const primary = draft.hostname.trim().toLowerCase().replace(/\.$/, "");
    const useApex = primary.startsWith("www.");
    const hostname = useApex ? primary.slice(4) : primary && "www." + primary;
    setDraft({ ...draft, redirect: enabled ? { hostname, recordType: useApex ? "A" : "CNAME", recordValue: "" } : null });
  }
  return (
    <form className="studio-form domain-form" onSubmit={onSave}>
      <HostnameField name="Primary hostname" value={draft.hostname} placeholder="example.com" disabled={busy}
        onChange={(hostname) => setDraft({ ...draft, hostname })} />
      <fieldset className="domain-field-group">
        <legend>Primary routing records</legend>
        <p className="domain-note">
          Add the primary hostname to your hosting project. Enter the DNS targets it assigns here.
          On Vercel, find them in Project Settings → Domains.
        </p>
        <RoutingFields type={draft.recordType} value={draft.recordValue} busy={busy}
          required={additionalRecords.length > 0} addressesOnly={additionalRecords.length > 0}
          onType={(recordType) => setDraft({ ...draft, recordType, recordValue: "" })}
          onValue={(recordValue) => setDraft({ ...draft, recordValue })} />
        {additionalRecords.map((record, index) => (
          <RoutingFields key={index} type={record.type} value={record.value} addressesOnly required busy={busy}
            extraLabel={"additional address " + (index + 1)}
            onType={(type) => { if (type !== "CNAME") updateAddress(index, { type, value: "" }); }}
            onValue={(value) => updateAddress(index, { value })}
            onRemove={() => setDraft({ ...draft, additionalRecords: additionalRecords.filter((_, i) => i !== index) })} />
        ))}
        {draft.recordType !== "CNAME" && additionalRecords.length < maxAdditionalRecords && (
          <button type="button" className="btn secondary" disabled={busy}
            onClick={() => setDraft({ ...draft, additionalRecords: [
              ...additionalRecords, { type: draft.recordType === "AAAA" ? "AAAA" : "A", value: "" },
            ] })}>
            <Plus size={15} aria-hidden /> Add another address
          </button>
        )}
      </fieldset>
      <fieldset className="domain-field-group">
        <legend>Domain redirect</legend>
        <label className="domain-redirect-toggle">
          <input type="checkbox" checked={!!redirect} disabled={busy}
            onChange={(event) => toggleRedirect(event.target.checked)} />
          Redirect another hostname to the primary domain
        </label>
        {redirect && (
          <>
            <HostnameField name="Redirect hostname" value={redirect.hostname} placeholder="www.example.com" disabled={busy}
              onChange={(hostname) => setDraft({ ...draft, redirect: { ...redirect, hostname } })} />
            <RoutingFields type={redirect.recordType} value={redirect.recordValue} busy={busy} required extraLabel="redirect"
              onType={(recordType) => setDraft({ ...draft, redirect: { ...redirect, recordType, recordValue: "" } })}
              onValue={(recordValue) => setDraft({ ...draft, redirect: { ...redirect, recordValue } })} />
            <p className="domain-note">At your host, set this hostname to permanently redirect (308) to {draft.hostname.trim() || "the primary hostname"}.</p>
          </>
        )}
      </fieldset>
      {!existing && <p className="domain-note">Save the domain to get its unique TXT ownership record. You can add hosting targets later.</p>}
      <div className="domain-actions">
        <button type="submit" className="btn primary" disabled={busy || !changed || !draft.hostname.trim()}>
          {busy ? "Saving…" : existing ? "Save domain changes" : "Add domain"}
        </button>
        {existing && <button type="button" className="btn secondary" disabled={busy} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
