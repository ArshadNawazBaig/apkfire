export type DomainRecordType = "A" | "AAAA" | "CNAME";
export const maxAdditionalRecords = 8;

export interface DomainRoute {
  hostname: string;
  recordType: DomainRecordType;
  recordValue: string;
}

export interface DomainSettings extends DomainRoute {
  additionalRecords?: { type: "A" | "AAAA"; value: string }[];
  redirect?: DomainRoute | null;
}

/** Publishing the same addresses in a different order keeps the DNS proof valid. */
export function sameAddressSet(
  current: NonNullable<DomainSettings["additionalRecords"]>,
  saved: NonNullable<DomainSettings["additionalRecords"]>,
) {
  return current.length === saved.length && current.every((record) =>
    saved.some((old) => old.type === record.type && old.value === record.value));
}

export interface DomainBinding extends DomainSettings {
  id: string;
  siteId: string;
  token: string;
  verifiedAt: string | null;
  checkedAt: string | null;
  revision: string;
}

export type DnsResult = "match" | "missing" | "mismatch" | "unavailable";

export interface DomainChecks {
  ownership: DnsResult;
  traffic: DnsResult | "unconfigured";
  recordResults?: DnsResult[];
}

export interface DomainSetup {
  binding:
    | (DomainSettings &
        Pick<DomainBinding, "revision" | "verifiedAt" | "checkedAt">)
    | null;
  records: {
    type: DomainRecordType | "TXT";
    name: string;
    value: string;
    purpose: "ownership" | "traffic" | "redirect";
  }[];
  checks?: DomainChecks;
  mode: "local" | "connected";
}
