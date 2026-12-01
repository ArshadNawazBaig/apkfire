import "server-only";
import { isIP } from "node:net";
import { domainToASCII } from "node:url";
import { StudioError } from "./server-config";
import { maxAdditionalRecords } from "./domain-types";
import type {
  DomainBinding,
  DomainChecks,
  DomainRoute,
  DomainSettings,
  DomainSetup,
} from "./domain-types";

const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const privateSuffixes = new Set([
  "localhost",
  "local",
  "internal",
  "test",
  "invalid",
  "onion",
  "arpa",
]);
export const ownershipPrefix = "_arcadepress.";

function hostname(value: string) {
  const input = value.trim().replace(/\.$/, "");
  if (/[\s\u0000-\u001f\u007f/:@?#%\\*\[\]]/u.test(input))
    throw new StudioError(
      400,
      "Enter a hostname without a protocol, port or path.",
    );
  const normalized = domainToASCII(input).toLowerCase();
  const parts = normalized.split(".");
  const suffix = parts.at(-1)!;
  if (
    parts.length < 2 ||
    normalized.length > 253 ||
    isIP(normalized) ||
    privateSuffixes.has(suffix) ||
    /^\d+$/.test(suffix) ||
    !parts.every((part) => label.test(part))
  ) {
    throw new StudioError(
      400,
      "Enter a public DNS hostname such as games.yourdomain.com.",
    );
  }
  return normalized;
}

function addressValue(type: "A" | "AAAA", value: string) {
  const target = value.trim();
  const family = type === "A" ? 4 : 6;
  if (target.includes("%") || isIP(target) !== family)
    throw new StudioError(400, `Enter the IPv${family} address supplied by your host.`);
  return family === 6 ? new URL(`http://[${target}]`).hostname.slice(1, -1) : target;
}

function normalizeRoute(input: DomainRoute): DomainRoute {
  const name = hostname(input.hostname);
  let target = input.recordValue.trim();
  if (target && input.recordType === "CNAME") {
    target = hostname(target);
    if (name === target)
      throw new StudioError(400, "A CNAME must point to a different hostname.");
  } else if (target && input.recordType !== "CNAME") {
    target = addressValue(input.recordType, target);
  }
  return { hostname: name, recordType: input.recordType, recordValue: target };
}

export function normalizeAdditionalRecords(
  primary: Pick<DomainRoute, "recordType" | "recordValue">,
  records: DomainSettings["additionalRecords"],
): DomainSettings["additionalRecords"] {
  if (!records?.length) return records;
  if (records.length > maxAdditionalRecords)
    throw new StudioError(400, `Use up to ${maxAdditionalRecords} additional addresses.`);
  if (primary.recordType === "CNAME" || !primary.recordValue)
    throw new StudioError(400, "Additional addresses need a primary A or AAAA record and its target.");
  const seen = new Set([primary.recordValue]);
  return records.map(({ type, value }) => {
    const target = addressValue(type, value);
    if (seen.has(target)) throw new StudioError(400, "Enter each routing address only once.");
    seen.add(target);
    return { type, value: target };
  });
}

export function normalizeDomainRedirect(primary: DomainRoute, input: DomainSettings["redirect"], studioHost?: string) {
  if (!input) return input;
  const redirect = normalizeRoute(input);
  if (!redirect.recordValue)
    throw new StudioError(400, "Enter the hosting target for the redirect hostname.");
  if (redirect.hostname === primary.hostname || redirect.hostname === studioHost)
    throw new StudioError(400, "The redirect hostname must differ from the primary domain and the CMS address.");
  if (primary.recordType === "CNAME" && primary.recordValue === redirect.hostname &&
      redirect.recordType === "CNAME" && redirect.recordValue === primary.hostname)
    throw new StudioError(400, "These CNAME records point to each other. Use your hosting provider’s target.");
  return redirect;
}

export function domainSettings(input: DomainSettings, workspaceOrigin: string): DomainSettings {
  const primary = normalizeRoute(input);
  const studioHost = new URL(workspaceOrigin).hostname;
  if (primary.hostname === studioHost || (ownershipPrefix + primary.hostname).length > 253)
    throw new StudioError(400, "Choose a reader hostname distinct from the CMS address and short enough for its TXT record.");
  return {
    ...primary,
    additionalRecords: normalizeAdditionalRecords(primary, input.additionalRecords),
    redirect: normalizeDomainRedirect(primary, input.redirect, studioHost),
  };
}

export function dnsRecords(binding: DomainBinding): DomainSetup["records"] {
  const records: DomainSetup["records"] = [
    {
      type: "TXT",
      purpose: "ownership",
      name: ownershipPrefix + binding.hostname,
      value: "arcadepress-site-verification=" + binding.token,
    },
  ];
  if (binding.recordValue)
    records.push({
      type: binding.recordType,
      purpose: "traffic",
      name: binding.hostname,
      value: binding.recordValue,
    });
  for (const record of binding.additionalRecords ?? [])
    records.push({ ...record, name: binding.hostname, purpose: "traffic" });
  if (binding.redirect)
    records.push({
      type: binding.redirect.recordType, name: binding.redirect.hostname,
      value: binding.redirect.recordValue, purpose: "redirect",
    });
  return records;
}

export function domainSetup(
  binding: DomainBinding | null,
  mode: DomainSetup["mode"],
  checks?: DomainChecks,
): DomainSetup {
  if (!binding) return { binding: null, records: [], mode };
  const { hostname, recordType, recordValue, additionalRecords, redirect, revision, verifiedAt, checkedAt } =
    binding;
  return {
    binding: {
      hostname,
      recordType,
      recordValue,
      additionalRecords,
      redirect,
      revision,
      verifiedAt,
      checkedAt,
    },
    records: dnsRecords(binding),
    mode,
    checks,
  };
}
