import "server-only";
import { Resolver } from "node:dns/promises";
import { dnsRecords } from "./domain-config";
import type { DnsResult, DomainBinding, DomainChecks } from "./domain-types";

type Dns = Pick<
  Resolver,
  "resolve4" | "resolve6" | "resolveCname" | "resolveTxt"
>;

async function answers(query: Promise<string[]>): Promise<string[] | null> {
  try {
    return await query;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "ENODATA" || code === "ENOTFOUND" ? [] : null;
  }
}

function compare(records: string[] | null, target: string): DnsResult {
  if (!records) return "unavailable";
  if (!records.length) return "missing";
  return records.includes(target) ? "match" : "mismatch";
}

function ipv6(records: string[]) {
  return records.map((ip) => new URL(`http://[${ip}]`).hostname.slice(1, -1));
}

async function checkAlias(
  dns: Dns,
  hostname: string,
  target: string,
): Promise<DnsResult> {
  const aliases = await answers(
    dns
      .resolveCname(hostname)
      .then((values) =>
        values.map((value) => value.toLowerCase().replace(/\.$/, "")),
      ),
  );
  if (aliases === null || aliases.length > 0) return compare(aliases, target);

  // An ALIAS/flattened CNAME may publish only the hosting target's addresses.
  const [a, targetA, aaaa, targetAAAA] = await Promise.all([
    answers(dns.resolve4(hostname)),
    answers(dns.resolve4(target)),
    answers(dns.resolve6(hostname).then(ipv6)),
    answers(dns.resolve6(target).then(ipv6)),
  ]);
  if (
    a?.some((ip) => targetA?.includes(ip)) ||
    aaaa?.some((ip) => targetAAAA?.includes(ip))
  )
    return "match";
  if (!a || !targetA || !aaaa || !targetAAAA) return "unavailable";
  return a.length || aaaa.length ? "mismatch" : "missing";
}

export async function checkRecords(
  binding: DomainBinding,
  dns: Dns,
): Promise<DomainChecks> {
  const records = dnsRecords(binding);
  const lookups = new Map<string, Promise<string[] | null>>();
  const recordResults = await Promise.all(records.map(async ({ type, name, value }) => {
    if (type === "CNAME") return checkAlias(dns, name, value);
    const key = type + ":" + name;
    let lookup = lookups.get(key);
    if (!lookup) {
      const query = type === "TXT"
        ? dns.resolveTxt(name).then((rows) => rows.map((chunks) => chunks.join("")))
        : type === "A" ? dns.resolve4(name) : dns.resolve6(name).then(ipv6);
      lookup = answers(query);
      lookups.set(key, lookup);
    }
    return compare(await lookup, value);
  }));
  const primary = recordResults.filter((_, index) => records[index].purpose === "traffic");
  // A confirmed failure takes precedence over an inconclusive lookup for another record.
  const traffic = primary.includes("missing") ? "missing"
    : primary.includes("mismatch") ? "mismatch"
    : primary.includes("unavailable") ? "unavailable"
    : primary.length ? "match" : "unconfigured";
  return { ownership: recordResults[0], traffic, recordResults };
}

export async function verifyDns(binding: DomainBinding) {
  const resolver = new Resolver({ timeout: 2000, tries: 2 });
  const timeout = setTimeout(() => resolver.cancel(), 7000);
  try {
    return await checkRecords(binding, resolver);
  } finally {
    clearTimeout(timeout);
  }
}
