import type { AppfireOptions, FooterColumn, Site } from "@/lib/types";
import { canonicalReferenceId } from "@/lib/theme-compatibility";
import { categoryKey, resolvedCategoryNames, siteCategoryNames } from "@/lib/categories";
import type { EntrySummary } from "./paths";
import { authoredApp, entriesInOrder, referenceOrder } from "./reference-directory";

// The server projection and the reader must pick the same cards on every route.
export function footerApps(
  apps: EntrySummary[],
  column: FooterColumn,
  options: AppfireOptions,
): EntrySummary[] {
  const limit = column.limit ?? (column.kind === "selectedApps" ? undefined : 3);
  if (column.kind === "selectedApps" || column.appIds?.length)
    return entriesInOrder(apps, column.appIds ?? []).slice(0, limit);
  if (column.kind === "mostViewed") {
    if (!options.referenceCatalog) return [];
    if (options.footerColumns === undefined)
      return entriesInOrder(apps, referenceOrder.footerMostViewed).slice(0, limit);
    const ranked = new Set([...referenceOrder.footerMostViewed, ...referenceOrder.sidebarMostViewed]);
    return entriesInOrder(apps, [...ranked]).slice(0, limit);
  }
  if (column.kind !== "latest") return [];
  // Existing installations keep the curated demo feed until their columns are edited.
  if (options.referenceCatalog && options.footerColumns === undefined)
    return entriesInOrder(apps, referenceOrder.footerLatest).slice(0, limit);
  const newest = [...apps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!options.referenceCatalog) return newest.slice(0, limit);
  const ids = new Set([
    ...newest.filter(authoredApp).map((app) => app.id),
    ...referenceOrder.footerLatest,
    ...referenceOrder.latest,
    ...newest.map((app) => canonicalReferenceId(app.id)),
  ]);
  return entriesInOrder(apps, [...ids]).slice(0, limit);
}

export function footerCategories(site: Site, apps: EntrySummary[], column: FooterColumn) {
  const options = site.theme.appfire;
  if (column.categories !== undefined) {
    const known = new Set(siteCategoryNames(site, apps).map(categoryKey));
    return resolvedCategoryNames(options, column.categories)
      .filter((name) => known.has(categoryKey(name))).slice(0, column.limit);
  }
  const names = options?.referenceCatalog
    ? resolvedCategoryNames(options, [...referenceOrder.footerCategories, ...(options.catalogCategories ?? [])])
    : siteCategoryNames(site, apps).sort((a, b) => a.localeCompare(b));
  return names.slice(0, column.limit);
}
