import { Resolver } from "node:dns/promises";
import { readFileSync } from "node:fs";

// Loaded only by the disposable domain-settings server. Every answer comes from the test.
for (const [method, type] of Object.entries({
  resolve4: "A", resolve6: "AAAA", resolveCname: "CNAME", resolveTxt: "TXT",
})) {
  Resolver.prototype[method] = async (hostname) => {
    const records = JSON.parse(readFileSync(process.env.DOMAIN_TEST_ZONE, "utf8"));
    const reply = records[type + " " + hostname];
    if (Array.isArray(reply)) return reply;
    throw Object.assign(new Error("Fixture DNS lookup failed"), { code: reply ?? "ENODATA" });
  };
}
