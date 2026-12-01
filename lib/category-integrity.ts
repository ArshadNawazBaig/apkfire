import "server-only";
import {
  categoryKey,
  resolveCategory,
  sameCategory,
  siteCategoryNames,
} from "./categories";
import { StudioError } from "./server-config";
import type { CategoryChange, Entry, Site } from "./types";

export function assignEntryCategory(
  entry: Entry,
  previous: Entry | undefined,
  rules: CategoryChange[] | undefined,
): Entry {
  if (entry.type !== "post" || !entry.category || !rules?.length) return entry;
  if (
    previous?.type === "post" &&
    sameCategory(previous.category, entry.category)
  ) {
    return { ...entry, category: previous.category };
  }
  const category = resolveCategory({ categoryChanges: rules }, entry.category);
  if (!category)
    throw new StudioError(
      409,
      "This category was deleted. Restore it or choose another category before saving.",
    );
  return { ...entry, category };
}

export function categoryHistoryChanged(previous: Site, next: Site) {
  const before = previous.theme.appfire?.categoryChanges ?? [];
  const after = next.theme.appfire?.categoryChanges ?? [];
  return (
    before.length !== after.length ||
    before.some((rule, index) => {
      const updated = after[index];
      return (
        rule.name !== updated.name ||
        rule.hidden !== updated.hidden ||
        rule.aliases.length !== updated.aliases.length ||
        rule.aliases.some(
          (name, position) => name !== updated.aliases[position],
        )
      );
    })
  );
}

export function requireDistinctCategories(
  previous: Site,
  next: Site,
  entries: readonly Pick<Entry, "siteId" | "type" | "category">[],
) {
  const assigned = new Map<string, string>();
  for (const name of siteCategoryNames(previous, entries)) {
    const label = resolveCategory(next.theme.appfire, name);
    if (!label) continue;
    const key = categoryKey(label);
    const other = assigned.get(key);
    if (other) {
      throw new StudioError(
        409,
        `“${name}” and “${other}” already exist as separate categories. Choose a different name and save again.`,
      );
    }
    assigned.set(key, name);
  }
}
