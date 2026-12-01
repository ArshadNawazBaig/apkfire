import {
  categorySources,
  resolveCategory,
  sameCategory,
  siteCategoryNames,
} from "@/lib/categories";
import { referenceOrder } from "@/lib/appfire-reference-order";
import { referenceDemoPath } from "@/lib/theme-compatibility";
import type { Entry, MenuItem, Site } from "@/lib/types";
import {
  readDirectoryTarget,
  directoryPath,
  platformSitePath,
  sitePath,
  type DirectoryTarget,
} from "./paths";

type CategoryEntry = Pick<Entry, "siteId" | "type" | "category">;

export function categorySlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

export function categoryForSlug(
  site: Site,
  entries: readonly CategoryEntry[],
  slug: string,
): string | null | undefined {
  const options = site.theme.appfire,
    match = (name: string) =>
      categorySlug(name) === slug.normalize("NFC").toLowerCase();
  // References with identical transliterated slugs belong to the original archive first.
  const name =
    (options?.referenceCatalog
      ? Object.keys(referenceOrder.archives).find(match)
      : undefined) ??
    siteCategoryNames(site, entries).find(match) ??
    options?.categoryChanges
      ?.flatMap((change) => [change.name, ...change.aliases])
      .find(match);
  return name === undefined ? undefined : resolveCategory(options, name);
}

/** Interpret only the current site's category URLs. All other menu destinations stay independent. */
function archiveTarget(
  site: Site,
  entries: readonly CategoryEntry[],
  raw: string,
): DirectoryTarget | null | undefined {
  const relative =
    raw.startsWith("?") || (raw.startsWith("/") && !raw.startsWith("//"));
  let address: URL;
  try {
    address = new URL(raw, "https://menu.invalid/");
  } catch {
    return;
  }
  if (
    !relative &&
    (address.protocol !== "https:" ||
      address.username ||
      address.password ||
      (address.host !== site.domain && address.host !== site.publicAddress?.hostname))
  )
    return;
  const path = address.pathname.replace(/\/+$/, ""),
    siteRoot = platformSitePath(site);
  const scoped = path === siteRoot || path.startsWith(siteRoot + "/");
  const demoPath = site.theme.appfire?.referenceCatalog ? referenceDemoPath(path) : undefined;
  const localPath = scoped
    ? path.slice(siteRoot.length)
    : demoPath ?? path;
  const target = readDirectoryTarget(Object.fromEntries(address.searchParams));
  if (localPath === "" && target.category) return target;
  const parts = localPath.match(/^\/category\/([^/]+)(?:\/page\/(\d+))?$/);
  if (!parts) return;
  let slug: string;
  try {
    slug = decodeURIComponent(parts[1]);
  } catch {
    return;
  }
  const category = categoryForSlug(site, entries, slug);
  if (category == null) return category;
  return {
    ...target,
    category,
    page: parts[2] ? Number(parts[2]) : target.page,
  };
}

export function categoryMenuItems(
  site: Site,
  entries: readonly CategoryEntry[],
  items: MenuItem[],
  { keepEmptyGroups = false }: { keepEmptyGroups?: boolean } = {},
): MenuItem[] {
  const options = site.theme.appfire;
  const parentById = new Map(items.map((item) => [item.id, item.parentId]));
  const visible = new Map<string, MenuItem>();
  for (const item of items) {
    const target = archiveTarget(site, entries, item.url.trim());
    if (target === null) continue;
    if (!target?.category) {
      visible.set(item.id, item);
      continue;
    }
    const current = resolveCategory(options, target.category);
    if (!current) continue;
    // Manually written labels remain editable, while category-named labels track renames.
    const label = categorySources(options, current).some((name) =>
      sameCategory(name, item.label),
    )
      ? current
      : item.label;
    const url = directoryPath(site, { ...target, category: current }).slice(
      sitePath(site).length,
    );
    visible.set(item.id, { ...item, label, url });
  }
  const projected = [...visible.values()].map((item) => {
    let parentId = item.parentId;
    const ancestors = new Set<string>();
    while (parentId && !visible.has(parentId) && !ancestors.has(parentId)) {
      ancestors.add(parentId);
      parentId = parentById.get(parentId);
    }
    if (parentId && !visible.has(parentId)) parentId = undefined;
    return parentId === item.parentId ? item : { ...item, parentId };
  });
  if (keepEmptyGroups) return projected;
  const byId = new Map(projected.map((item) => [item.id, item]));
  const needed = new Set<string>();
  for (const link of projected.filter((item) => item.url !== "#")) {
    let ancestor: MenuItem | undefined = link;
    while (ancestor && !needed.has(ancestor.id)) {
      needed.add(ancestor.id);
      ancestor = ancestor.parentId ? byId.get(ancestor.parentId) : undefined;
    }
  }
  return projected.filter((item) => needed.has(item.id));
}
