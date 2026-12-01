import "server-only";
import { localDatabase } from "./local-store";
import { enrichDemoEntry } from "./seed";
import { getAppfireOptions, normalizeSite } from "./theme-defaults";
import type { Entry, Site } from "./types";

export function localFeedbackEntry(siteId: string, entryId: string) {
  const row = localDatabase().prepare(`
    SELECT s.value AS site, e.value AS entry FROM state,
      json_each(state.value, '$.sites') AS s, json_each(state.value, '$.entries') AS e
    WHERE s.value->>'id' = ? AND e.value->>'siteId' = ? AND e.value->>'id' = ?
      AND e.value->>'status' = 'published' LIMIT 1
  `).get(siteId, siteId, entryId);
  if (!row) return null;
  const site = normalizeSite(JSON.parse(String(row.site)) as Site);
  return {
    options: getAppfireOptions(site.theme),
    entry: enrichDemoEntry(JSON.parse(String(row.entry)) as Entry),
  };
}
