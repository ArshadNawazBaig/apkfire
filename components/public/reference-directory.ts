import { referenceOrder, referenceEntryIds } from "@/lib/appfire-reference-order";
import { canonicalReferenceId } from "@/lib/theme-compatibility";
export { referenceMenu } from "@/lib/appfire-reference-menu";
import type { EntrySummary } from "./paths";

export { referenceOrder };

export function entriesInOrder(
  entries: EntrySummary[],
  ids: readonly string[],
) {
  const available = new Map(entries.map((entry) => [entry.id, entry]));
  const byReference = new Map(entries.map((entry) => [canonicalReferenceId(entry.id), entry]));
  return ids.flatMap((id) => {
    const entry = available.get(id) ?? byReference.get(canonicalReferenceId(id));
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
  "appfire-hill-climb-racing",
  "appfire-pokemon-go",
]);
export function authoredApp(entry: EntrySummary) {
  return !sampleIds.has(canonicalReferenceId(entry.id));
}
