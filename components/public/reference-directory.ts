import { referenceOrder, referenceEntryIds } from "@/lib/appyn-reference-order";
export { referenceMenu } from "@/lib/appyn-reference-menu";
import type { EntrySummary } from "./paths";

export { referenceOrder };

export function entriesInOrder(
  entries: EntrySummary[],
  ids: readonly string[],
) {
  const available = new Map(entries.map((e) => [e.id, e]));
  return ids.flatMap((id) => {
    const entry = available.get(id);
    return entry ? [entry] : [];
  });
}

const sampleIds = new Set([
  ...referenceEntryIds,
  "minecraft",
  "genshin-impact",
  "subway-surfers",
  "brawl-stars",
  "stardew-valley",
  "among-us",
  "appyn-hill-climb-racing",
  "appyn-pokemon-go",
]);
export function authoredApp(entry: EntrySummary) {
  return !sampleIds.has(entry.id);
}
