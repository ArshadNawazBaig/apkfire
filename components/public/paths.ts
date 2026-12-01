import { entryKind } from "@/lib/theme-defaults";
import type { Block, Entry, MenuItem, Site } from "@/lib/types";

type SiteAddress = Pick<Site, "slug" | "publicAddress">;

export function platformSitePath(site: Pick<Site, "slug">) {
  return `/sites/${encodeURIComponent(site.slug)}`;
}

export function sitePath(site: SiteAddress) {
  return site.publicAddress?.atRoot ? "/" : platformSitePath(site);
}

export function entryPath(
  site: SiteAddress,
  entry: Pick<Entry, "slug">,
) {
  return sitePath(site).replace(/\/$/, "") + "/" + encodeURIComponent(entry.slug);
}

export interface DirectoryTarget {
  q?: string;
  category?: string;
  developer?: string;
  tag?: string;
  section?: "blog" | "games";
  page?: number;
  sourcePage?: number;
  throughPage?: number;
  from?: string;
  view?: "download" | "version" | "amp" | "gate";
}

export function searchScopeTarget({
  section, category, developer, tag, sourcePage, throughPage, from, view,
}: DirectoryTarget): DirectoryTarget {
  return { section, category, developer, tag, sourcePage, throughPage, from, view };
}

export function searchScopeParams(target: DirectoryTarget) {
  const params = new URLSearchParams();
  if (target.section) params.set("section", target.section);
  if (target.category) params.set("category", target.category);
  if (target.developer) params.set("developer", target.developer);
  if (target.tag) params.set("tag", target.tag);
  if (target.sourcePage && target.sourcePage > 1)
    params.set("sourcePage", String(target.sourcePage));
  if (target.throughPage && target.throughPage > 1)
    params.set("throughPage", String(target.throughPage));
  if (target.from) params.set("from", target.from);
  if (target.view) params.set("view", target.view);
  return params;
}

export function directoryPath(
  site: SiteAddress,
  target: DirectoryTarget = {},
) {
  const params = searchScopeParams(target);
  if (target.q?.trim()) params.set("q", target.q.trim());
  if (target.page && target.page > 1) params.set("page", String(target.page));
  return sitePath(site) + (params.size ? "?" + params.toString() : "");
}

export function readDirectoryTarget(
  params: Record<string, string | string[] | undefined>,
): DirectoryTarget {
  const value = (key: string) =>
    typeof params[key] === "string" ? params[key].slice(0, 300) : undefined;
  const section = value("section");
  const q = value("q")?.trim();
  const view = q ? value("view") : undefined;
  function pageNumber(key: string) {
    const page = Number(value(key));
    return Number.isSafeInteger(page) && page > 1 ? page : undefined;
  }
  return {
    section: section === "blog" || section === "games" ? section : undefined,
    q,
    category: value("category")?.trim(),
    developer: value("developer")?.trim(),
    tag: value("tag")?.trim(),
    page: pageNumber("page"),
    sourcePage: q ? pageNumber("sourcePage") : undefined,
    throughPage: q ? pageNumber("throughPage") : undefined,
    from: q ? value("from") || undefined : undefined,
    view: view === "download" || view === "version" || view === "amp" || view === "gate"
      ? view
      : undefined,
  };
}

export type GameSummary = Pick<
  Block,
  "text" | "version" | "publisher" | "size" | "rating" | "ratingCount" | "mod"
>;
export type EntrySummary = Pick<
  Entry,
  | "id"
  | "siteId"
  | "author"
  | "type"
  | "title"
  | "slug"
  | "excerpt"
  | "status"
  | "category"
  | "coverImage"
  | "updatedAt"
  | "createdAt"
  | "publishedAt"
  | "tags"
  | "postKind"
> & {
  game?: GameSummary;
  featureImage?: string;
};

// The original sample icons have corresponding local panoramic publisher art.
const sampleArt: Record<string, string> = {
  "/games/minecraft.jpg": "/games/minecraft-landscape.jpg",
  "/games/stardew-valley.jpg": "/games/stardew-valley-landscape.jpg",
  "/games/subway-surfers.jpg": "/games/subway-surfers-feature.webp",
  "/games/brawl-stars.jpg": "/games/brawl-stars-feature.webp",
  "/games/genshin-impact.jpg": "/games/genshin-impact-feature.webp",
  "/games/among-us.jpg": "/games/among-us-feature.webp",
};

export function cardArtwork(coverImage: string, firstScreenshot?: string) {
  return sampleArt[coverImage] || firstScreenshot || coverImage;
}

export function summarizeEntry(entry: Entry): EntrySummary {
  const {
    id,
    author,
    siteId,
    type,
    title,
    slug,
    excerpt,
    status,
    category,
    coverImage,
    updatedAt,
    createdAt,
    publishedAt,
    tags,
  } = entry;
  const detail = entry.blocks.find((block) => block.type === "game");
  const game = detail
    ? {
        text: detail.text,
        version: detail.version,
        publisher: detail.publisher,
        size: detail.size,
        rating: detail.rating,
        ratingCount: detail.ratingCount,
        mod: detail.mod,
      }
    : undefined;
  return {
    id,
    author,
    siteId,
    type,
    title,
    slug,
    excerpt,
    status,
    category,
    coverImage,
    updatedAt,
    createdAt,
    publishedAt,
    tags,
    postKind: entryKind(entry),
    game,
    featureImage:
      cardArtwork(coverImage, detail?.screenshots?.[0]?.url),
  };
}

export function appTitle(entry: EntrySummary) {
  return (entry.postKind === "app" && entry.game?.text) || entry.title;
}

export function matchesSearch(entry: EntrySummary, query: string) {
  const text = [
    entry.title,
    entry.game?.text,
    entry.game?.publisher,
    entry.category,
    entry.excerpt,
    ...(entry.tags || []),
  ]
    .join(" ")
    .toLocaleLowerCase();
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

export function resolveMenuLink(site: Site, item: MenuItem, entries: EntrySummary[]) {
  const raw = item.url.trim();
  if (raw.startsWith("?"))
    return {
      target: readDirectoryTarget(Object.fromEntries(new URLSearchParams(raw))),
    };
  if (raw === "/") return { target: {} };
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    const internal = raw.split(/[?#]/)[0].replace(/^\/+|\/+$/g, ""),
      entry = entries.find((e) => e.slug === internal);
    return entry ? { entry } : { href: sitePath(site).replace(/\/$/, "") + raw };
  }
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password)
      return { href: url.href };
  } catch {}
  return { target: {} };
}
