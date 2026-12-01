import "server-only";
import { isIP } from "node:net";
import { domainToASCII } from "node:url";
import { StudioError } from "./server-config";
import type {
  DomainBinding,
  DomainChecks,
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

export function domainSettings(
  input: DomainSettings,
  workspaceOrigin: string,
): DomainSettings {
  const name = hostname(input.hostname);
  if (
    name === new URL(workspaceOrigin).hostname ||
    (ownershipPrefix + name).length > 253
  )
    throw new StudioError(
      400,
      "Choose a reader hostname distinct from the CMS address and short enough for its TXT record.",
    );
  let target = input.recordValue.trim();
  if (target) {
    if (input.recordType === "CNAME") {
      target = hostname(target);
      if (name === target)
        throw new StudioError(
          400,
          "The CNAME target must be the destination supplied by your host.",
        );
    } else {
      const family = input.recordType === "A" ? 4 : 6;
      if (target.includes("%") || isIP(target) !== family)
        throw new StudioError(
          400,
          `Enter the IPv${family} address supplied by your host.`,
        );
      if (family === 6)
        target = new URL(`http://[${target}]`).hostname.slice(1, -1);
    }
  }
  return { hostname: name, recordType: input.recordType, recordValue: target };
}

export function dnsRecords(binding: DomainBinding): DomainSetup["records"] {
  const records: DomainSetup["records"] = [
    {
      type: "TXT",
      name: ownershipPrefix + binding.hostname,
      value: "arcadepress-site-verification=" + binding.token,
    },
  ];
  if (binding.recordValue)
    records.push({
      type: binding.recordType,
      name: binding.hostname,
      value: binding.recordValue,
    });
  return records;
}

export function domainSetup(
  binding: DomainBinding | null,
  mode: DomainSetup["mode"],
  checks?: DomainChecks,
): DomainSetup {
  if (!binding) return { binding: null, records: [], mode };
  const { hostname, recordType, recordValue, revision, verifiedAt, checkedAt } =
    binding;
  return {
    binding: {
      hostname,
      recordType,
      recordValue,
      revision,
      verifiedAt,
      checkedAt,
    },
    records: dnsRecords(binding),
    mode,
    checks,
  };
}
