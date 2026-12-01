import { referenceOrder } from "./appfire-reference-order";
import type {
  AppfireOptions,
  CategoryChange,
  Entry,
  SavedAppfireOptions,
  Site,
} from "./types";

export const maxCatalogCategories = 200;
export const maxCategoryLength = 120;
export const maxCategoryChanges = 600;
export const maxCategoryHistory = 3000;

type CategoryOptions = Pick<SavedAppfireOptions, "categoryChanges"> | undefined;
type CategoryPatch = Pick<
  AppfireOptions,
  "catalogCategories" | "categoryChanges" | "categories" | "homeCategories"
>;
type CategoryAction =
  | { type: "add" | "delete"; name: string }
  | { type: "rename"; name: string; to: string };
type ChangeResult =
  { patch: CategoryPatch; error?: never } | { patch?: never; error: string };

export function categoryName(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function categoryKey(value: string): string {
  return categoryName(value).toLowerCase();
}

export function sameCategory(a: string, b: string): boolean {
  const key = categoryKey(a);
  return Boolean(key) && key === categoryKey(b);
}

export function categoryNameError(
  value: string,
  existing: readonly string[] = [],
): string | undefined {
  const name = categoryName(value);
  if (!name) return "Enter a category name.";
  if (name.length > maxCategoryLength)
    return `Use ${maxCategoryLength} characters or fewer.`;
  if (/[\u0000-\u001f\u007f-\u009f]/u.test(name))
    return "Remove control characters from the category name.";
  if (existing.some((label) => sameCategory(name, label)))
    return "This category already exists.";
}

export function uniqueCategoryNames(labels: readonly string[]): string[] {
  const names = new Map<string, string>();
  for (const label of labels) {
    const name = categoryName(label);
    const key = categoryKey(name);
    if (!categoryNameError(name) && !names.has(key)) names.set(key, name);
  }
  return Array.from(names.values());
}

// An entry keeps its stored assignment. A site's short category history maps
// existing assignments, old bookmarks and generated links to one current name.
const indexes = new WeakMap<CategoryChange[], Map<string, CategoryChange>>();

function findChange(
  options: CategoryOptions,
  name: string,
): CategoryChange | undefined {
  const rules = options?.categoryChanges;
  if (!rules?.length) return undefined;
  let index = indexes.get(rules);
  if (!index) {
    index = new Map();
    for (const rule of rules) {
      for (const label of [rule.name, ...rule.aliases])
        index.set(categoryKey(label), rule);
    }
    indexes.set(rules, index);
  }
  return index.get(categoryKey(name));
}

export function resolveCategory(
  options: CategoryOptions,
  value: string,
): string | null {
  const name = categoryName(value);
  if (categoryNameError(name)) return null;
  const rule = findChange(options, name);
  return rule?.hidden ? null : (rule?.name ?? name);
}

export function resolvedCategoryNames(
  options: CategoryOptions,
  names: readonly string[],
): string[] {
  return uniqueCategoryNames(
    names.map((name) => resolveCategory(options, name) ?? ""),
  );
}

export function categorySources(
  options: CategoryOptions,
  name: string,
): string[] {
  const resolved = resolveCategory(options, name);
  if (!resolved) return [];
  const rule = findChange(options, resolved);
  return [resolved, ...(rule?.aliases ?? [])];
}

export function withCategory<T extends Pick<Entry, "type" | "category">>(
  options: CategoryOptions,
  entry: T,
): T {
  if (entry.type !== "post") return entry;
  const category = resolveCategory(options, entry.category) ?? "";
  return category === entry.category ? entry : { ...entry, category };
}

// Disjoint groups have no ambiguous alias, even when an old name is restored.
export function validCategoryHistory(
  rules: readonly CategoryChange[],
): boolean {
  if (rules.length > maxCategoryChanges) return false;
  const names = new Set<string>();
  for (const rule of rules) {
    for (const label of [rule.name, ...rule.aliases]) {
      const key = categoryKey(label);
      if (categoryNameError(label) || names.has(key)) return false;
      names.add(key);
    }
  }
  return names.size <= maxCategoryHistory;
}

// The editor passes all its own records. Public callers pass published records
// so private draft labels never become visible through taxonomy discovery.
export function siteCategoryNames(
  site: Site,
  entries: readonly Pick<Entry, "siteId" | "type" | "category">[],
): string[] {
  const saved = site.theme.appfire;
  return resolvedCategoryNames(saved, [
    ...(saved?.catalogCategories ?? []),
    ...(saved?.categories ?? []),
    ...(saved?.homeCategories ?? []),
    ...(saved?.referenceCatalog ? Object.keys(referenceOrder.archives) : []),
    ...entries
      .filter((entry) => entry.siteId === site.id && entry.type === "post")
      .map((entry) => entry.category),
    ...(saved?.categoryChanges ?? []).map((group) => group.name),
  ]);
}

export function changeSiteCategory(
  options: AppfireOptions,
  available: readonly string[],
  action: CategoryAction,
): ChangeResult {
  const label = categoryName(action.name);
  const target = action.type === "rename" ? categoryName(action.to) : label;
  const problem = categoryNameError(label) || categoryNameError(target);
  if (problem) return { error: problem };
  const known = findChange(options, label);
  const existing = available.find((name) =>
    sameCategory(name, known?.name ?? label),
  );
  if (action.type === "add") {
    if (known && !known.hidden)
      return { error: `This name already belongs to ${known.name}.` };
    if (!known && existing) return { error: "This category already exists." };
    if (!known && options.catalogCategories.length >= maxCatalogCategories) {
      return {
        error: `The category library supports up to ${maxCatalogCategories} registered names.`,
      };
    }
  } else if (known?.hidden || (!known && !existing)) {
    return { error: "This category is no longer available." };
  }

  const current = known?.name ?? existing ?? label;
  if (action.type === "rename") {
    const other = findChange(options, target);
    if (other && other !== known)
      return { error: `This name already belongs to ${other.name}.` };
    if (
      !sameCategory(current, target) &&
      available.some((name) => sameCategory(name, target))
    ) {
      return { error: "This category already exists." };
    }
  }

  let rules = options.categoryChanges;
  if (action.type !== "add" || known) {
    const name = action.type === "delete" ? current : target;
    const aliases = uniqueCategoryNames([
      ...(known?.aliases ?? []),
      current,
    ]).filter((alias) => !sameCategory(alias, name));
    const next = { name, aliases, hidden: action.type === "delete" };
    rules = known
      ? rules.map((rule) => (rule === known ? next : rule))
      : [...rules, next];
    if (!validCategoryHistory(rules))
      return {
        error: "This change exceeds the site's category history limit.",
      };
  }
  const revised = { categoryChanges: rules };
  const registry = resolvedCategoryNames(revised, options.catalogCategories);
  if (action.type === "add" && registry.length < maxCatalogCategories)
    registry.push(target);
  return {
    patch: {
      categoryChanges: rules,
      catalogCategories: uniqueCategoryNames(registry),
      categories: resolvedCategoryNames(revised, options.categories),
      homeCategories: resolvedCategoryNames(revised, options.homeCategories),
    },
  };
}
