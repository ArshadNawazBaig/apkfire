import { getAppfireOptions } from "@/lib/theme-defaults";
import { canonicalReferenceId } from "@/lib/theme-compatibility";
import {
  categoryKey,
  sameCategory,
  siteCategoryNames,
  resolveCategory,
  resolvedCategoryNames,
  categorySources,
  withCategory,
} from "@/lib/categories";
import { themeSectionEnabled } from "@/lib/theme-sections";
import type { AppfireOptions, Site, SavedAppfireOptions } from "@/lib/types";
import {
  matchesSearch,
  type DirectoryTarget,
  type EntrySummary,
} from "./paths";

import {
  authoredApp,
  entriesInOrder,
  referenceOrder,
} from "./reference-directory";

const referenceCategoryNames = new Map(
  Object.keys(referenceOrder.archives).map((name) => [categoryKey(name), name]),
);

export function categoryListing(
  apps: EntrySummary[],
  category: string,
  options: SavedAppfireOptions | undefined,
) {
  const canonical = resolveCategory(options, category);
  if (!canonical) return { archive: [], home: [], pages: null };
  const keys = new Set(categorySources(options, canonical).map(categoryKey));
  const primaryMember = (entry: EntrySummary) =>
    keys.has(categoryKey(entry.category));
  const members = apps.filter(
    (entry) =>
      primaryMember(entry) ||
      entry.tags?.some((tag) => keys.has(categoryKey(tag))),
  );
  const name =
    options?.referenceCatalog && options.order === "updated"
      ? [...keys].map((key) => referenceCategoryNames.get(key)).find(Boolean)
      : undefined;
  if (!name) return { archive: members, home: members, pages: null };

  const homeIds = referenceOrder.categories[name] ?? [];
  const sourcePages = referenceOrder.archivePages[name];
  const sourceIds = new Set([...homeIds, ...referenceOrder.archives[name]]);
  // Some demo tags share a name with a separate category archive. Keep those
  // original memberships while allowing editors to reassign any app.
  const additions = members.filter(
    (entry) =>
      !sourceIds.has(canonicalReferenceId(entry.id)) && (primaryMember(entry) || authoredApp(entry)),
  );
  const pages = sourcePages
    .map((ids) => entriesInOrder(members, ids))
    .filter((page) => page.length);
  const featured = entriesInOrder(members, homeIds);
  const homeIdsShown = new Set(
    [...additions, ...featured].map((entry) => entry.id),
  );
  return {
    archive: [...additions, ...pages.flat()],
    home: [
      ...additions,
      ...featured,
      ...members.filter(
        (entry) => sourceIds.has(canonicalReferenceId(entry.id)) && !homeIdsShown.has(entry.id),
      ),
    ],
    pages: additions.length || !pages.length ? null : pages,
  };
}

function stableOrder(id: string, day: string) {
  let hash = 5381;
  for (const c of id + day) hash = Math.imul(33, hash) ^ c.charCodeAt(0);
  return hash >>> 0;
}
function sortedApps(
  entries: EntrySummary[],
  order: "published" | "updated" | "random",
) {
  if (order === "random") {
    const day = new Date().toISOString().slice(0, 10);
    return [...entries].sort(
      (a, b) => stableOrder(a.id, day) - stableOrder(b.id, day),
    );
  }
  const when = (e: EntrySummary) =>
    order === "published" ? e.publishedAt || e.createdAt : e.updatedAt;
  return [...entries].sort((a, b) => when(b).localeCompare(when(a)));
}

function homeAppSections(
  options: AppfireOptions,
  home: boolean,
  apps: EntrySummary[],
) {
  let featured: EntrySummary[] = [];
  if (
    home &&
    options.showFeatured &&
    themeSectionEnabled(options, "featured")
  ) {
    const ids = options.featuredIds.length
      ? options.featuredIds
      : referenceOrder.featured;
    const curated = options.featuredIds.length > 0 || options.referenceCatalog;
    featured = (curated ? entriesInOrder(apps, ids) : apps).slice(0, 5);
  }
  let topRated: EntrySummary[] = [];
  if (
    home &&
    options.showTopRated &&
    themeSectionEnabled(options, "topRated")
  ) {
    const rated = apps.filter(
      (entry) => typeof entry.game?.rating === "number",
    );
    topRated = (
      options.referenceCatalog
        ? entriesInOrder(rated, referenceOrder.topRated)
        : rated.sort((a, b) => (b.game?.rating ?? 0) - (a.game?.rating ?? 0))
    ).slice(0, 10);
  }
  const mods =
    home && options.showMods && themeSectionEnabled(options, "mods")
      ? apps.filter((entry) => entry.game?.mod).slice(0, options.categoryLimit)
      : [];
  const categories = home
    ? resolvedCategoryNames(options, options.homeCategories)
        .map((category) => ({
          category,
          entries: categoryListing(apps, category, options).home.slice(
            0,
            options.categoryLimit,
          ),
        }))
        .filter((group) => group.entries.length)
    : [];
  return { featured, topRated, mods, categories };
}

function uniqueApps(site: Site, entries: EntrySummary[]) {
  const apps = entries.filter(
    (entry) =>
      entry.siteId === site.id &&
      entry.status === "published" &&
      entry.type === "post" &&
      entry.postKind === "app",
  );
  return [...new Map(apps.map((entry) => [entry.id, entry])).values()];
}

export function visibleDirectoryApps(
  site: Site,
  sections: ReturnType<typeof homeAppSections>,
  visible: EntrySummary[],
) {
  return uniqueApps(site, [
    ...sections.featured,
    ...sections.topRated,
    ...visible,
    ...sections.mods,
    ...sections.categories.flatMap((group) => group.entries),
  ]);
}

function directoryPageContent(
  site: Site,
  entries: EntrySummary[],
  target: DirectoryTarget,
  throughPage = 1,
) {
  const o = getAppfireOptions(site.theme);
  const published = entries
    .filter((e) => e.siteId === site.id && e.status === "published")
    .map((entry) => withCategory(o, entry));
  const apps = sortedApps(
    published.filter((e) => e.type === "post" && e.postKind === "app"),
    o.order,
  );
  const sortedBlogs = sortedApps(
    published.filter((e) => e.type === "post" && e.postKind === "blog"),
    o.order,
  );
  const reference = o.referenceCatalog && o.order === "updated";
  const blogs = reference
    ? [
        ...sortedBlogs.filter((entry) => !referenceOrder.blog.includes(canonicalReferenceId(entry.id))),
        ...entriesInOrder(sortedBlogs, referenceOrder.blog),
      ]
    : sortedBlogs;
  const ordered = reference
    ? [
        ...apps.filter(authoredApp),
        ...entriesInOrder(apps, referenceOrder.latest),
      ]
    : apps;
  const homeListing =
    !target.category && !target.developer && !target.tag && !target.section;
  const home = homeListing && !target.page;
  const blog = target.section === "blog";
  const requestedCategory = target.category;
  const currentCategory = requestedCategory
    ? resolveCategory(o, requestedCategory)
    : null;
  const blogMembers =
    blog && requestedCategory
      ? blogs.filter((entry) =>
          Boolean(
            currentCategory && sameCategory(entry.category, currentCategory),
          ),
        )
      : blogs;
  const category =
    !blog && requestedCategory
      ? categoryListing(apps, requestedCategory, o)
      : null;
  const archiveBuckets =
    o.postsPerPage === 30 ? (category?.pages ?? null) : null;
  const taxonomyResults = target.developer
    ? apps.filter((e) => e.game?.publisher === target.developer)
    : target.tag
      ? published.filter((e) => e.tags?.includes(target.tag!))
      : undefined;
  const matched = blog
    ? blogMembers
    : (taxonomyResults ?? category?.archive ?? ordered);
  const limit = blog ? o.blogPerPage : o.postsPerPage;
  const totalPages =
    archiveBuckets?.length || Math.max(1, Math.ceil(matched.length / limit));
  const current = Math.min(totalPages, target.page || 1);
  const end =
    current === 1 && o.infiniteScroll
      ? Math.max(current, throughPage)
      : current;
  const visible = archiveBuckets
    ? archiveBuckets.slice(current - 1, end).flat()
    : matched.slice((current - 1) * limit, end * limit);
  const showList =
    !homeListing || (o.showLatest && themeSectionEnabled(o, "latest"));
  const sections = homeAppSections(o, home, apps);
  const searchEntries = (target.page ?? 1) > totalPages
    ? []
    : visibleDirectoryApps(site, sections, showList ? visible : []);
  return {
    published,
    sections,
    searchEntries,
    showList,
    visible,
    apps,
    blogs,
    home,
    homeListing,
    blog,
    matched,
    limit,
    totalPages,
    current,
    archiveBuckets,
    taxonomyExists:
      !taxonomyResults ||
      taxonomyResults.length > 0 ||
      Boolean(
        target.tag &&
          o.referenceCatalog &&
          referenceOrder.sidebarTags.includes(target.tag),
      ),
    categoryExists:
      !requestedCategory ||
      Boolean(
        currentCategory &&
          (category?.archive.length ||
            (blog && blogMembers.length) ||
            siteCategoryNames(site, blog ? blogs : apps).some((name) =>
              sameCategory(name, currentCategory),
            )),
      ),
  };
}

export function directoryState(
  site: Site,
  entries: EntrySummary[],
  target: DirectoryTarget,
  entrySearchApps?: EntrySummary[],
  loaded = 1,
) {
  if (!target.q) return directoryPageContent(site, entries, target, loaded);

  const source = directoryPageContent(
    site,
    entries,
    {
      section: target.section,
      category: target.category,
      developer: target.developer,
      tag: target.tag,
      page: target.sourcePage,
    },
    target.throughPage,
  );
  const searchEntries =
    target.from || target.view === "gate"
      ? uniqueApps(site, entrySearchApps ?? [])
      : source.searchEntries;
  const query = target.q;
  const matched = searchEntries.filter((entry) => matchesSearch(entry, query));
  const options = getAppfireOptions(site.theme);
  const limit = options.postsPerPage;
  const totalPages = Math.max(1, Math.ceil(matched.length / limit));
  const current = Math.min(totalPages, target.page || 1);
  const end = current === 1 && options.infiniteScroll ? loaded : current;
  return {
    ...source,
    home: false,
    homeListing: false,
    blog: false,
    showList: true,
    matched,
    searchEntries,
    limit,
    totalPages,
    current,
    archiveBuckets: null,
    visible: matched.slice((current - 1) * limit, end * limit),
  };
}

export type DirectoryPageView = Pick<ReturnType<typeof directoryState>,
  "published" | "apps" | "blogs" | "home" | "blog" | "totalPages" | "current" |
  "showList" | "visible" | "sections" | "searchEntries"
>;
