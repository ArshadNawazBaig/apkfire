export type DomainRecordType = "A" | "AAAA" | "CNAME";

export interface DomainSettings {
  hostname: string;
  recordType: DomainRecordType;
  recordValue: string;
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
}

export interface DomainSetup {
  binding:
    | (DomainSettings &
        Pick<DomainBinding, "revision" | "verifiedAt" | "checkedAt">)
    | null;
  records: { type: DomainRecordType | "TXT"; name: string; value: string }[];
  checks?: DomainChecks;
  mode: "local" | "connected";
}
