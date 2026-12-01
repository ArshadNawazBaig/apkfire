import { sameCategory } from "@/lib/categories";
import { catalogDownloadUrl, requiresDownloadGate } from "@/lib/catalog-shortlinks";
import { gamePageAddress } from "@/lib/game-website";
import { hasDownloadContent } from "@/lib/entry-display";
import type {
  AppVersion,
  AppfireOptions,
  Block,
  Entry,
  Site,
} from "@/lib/types";
import { entryPath, type EntrySummary } from "../paths";

export function secureUrl(raw?: string) {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    /* Empty or invalid destinations do not become links. */
  }
  return undefined;
}
export function gameWebsiteDestination(game: Block, site: Site) {
  for (const value of [game.liveWebsiteUrl, game.storeUrl]) {
    const website = gamePageAddress(value);
    if (!website) continue;
    if (requiresDownloadGate(site)) {
      const gate = catalogDownloadUrl(site, website);
      const files = [...(game.downloads ?? []), ...(game.versions ?? [])];
      if (files.some(({ url }) => url === gate || secureUrl(url) === website)) continue;
    }
    return website;
  }
}

export function websiteButtonSettings(game: Block, options: AppfireOptions) {
  return {
    label:
      game.websiteButtonText?.trim() ||
      options.websiteButtonText?.trim() ||
      "Download Now",
    downloadDelay: options.downloadDelay,
    redirectDelay: game.websiteRedirectDelay ?? options.redirectDelay,
  };
}

export function downloadContentBlocks(
  game: Block,
  installHelp: string,
): Block[] {
  if (hasDownloadContent(game.downloadContent)) return game.downloadContent;
  if (installHelp.trim()) {
    return [
      {
        id: "download-help",
        type: "paragraph",
        text: installHelp,
        formatting: [],
      },
    ];
  }
  return [];
}
export function versionKey(version: Pick<AppVersion, "version" | "date">) {
  const source = version.version.trim() + "|" + version.date;
  let hash = 2166136261;
  for (const char of source)
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const slug =
    version.version
      .toLowerCase()
      .replace(/[^a-z0-9.]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "release";
  return slug + "-" + (hash >>> 0).toString(36);
}
export function versionPath(site: Site, entry: Entry, index: number) {
  const release = entry.blocks.find((b) => b.type === "game")?.versions?.[
    index
  ];
  return (
    entryPath(site, entry) +
    "/versions/" +
    (release ? versionKey(release) : String(index + 1))
  );
}
export function appDate(value?: string) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
}

function stableHash(text: string) {
  let hash = 2166136261;
  for (const c of text) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}
export function relatedEntries(
  entry: Entry,
  entries: EntrySummary[],
  options: AppfireOptions,
) {
  const words = new Set(
    entry.title.toLocaleLowerCase().split(/\W+/).filter(Boolean),
  );
  const tags = new Set((entry.tags || []).map((t) => t.toLowerCase()));
  const candidates = entries.filter(
    (item) =>
      item.id !== entry.id &&
      item.siteId === entry.siteId &&
      item.status === "published" &&
      item.type === "post" &&
      item.postKind !== "blog",
  );
  const score = (item: EntrySummary) => {
    if (options.relatedBy === "tag")
      return (item.tags || []).filter((t) => tags.has(t.toLowerCase())).length;
    if (options.relatedBy === "title")
      return item.title
        .toLocaleLowerCase()
        .split(/\W+/)
        .filter((w) => words.has(w)).length;
    if (options.relatedBy === "random") return stableHash(entry.id + item.id);
    return sameCategory(item.category, entry.category) ? 1 : 0;
  };
  return candidates
    .sort(
      (a, b) => score(b) - score(a) || b.updatedAt.localeCompare(a.updatedAt),
    )
    .slice(0, options.relatedLimit);
}

export type WebsiteCountdownStart = "availability" | "redirect";

export function websiteCountdownPath(
  site: Site,
  entry: Entry,
  alreadyAvailable = false,
) {
  const start = alreadyAvailable ? "website-redirect" : "website";
  return (
    entryPath(site, entry) + "/download?start=" + start + "#app-download-links"
  );
}
