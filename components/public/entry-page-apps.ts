import { withCategory } from "@/lib/categories";
import { appSectionsForView, contentBoxesForView } from "@/lib/entry-display";
import { getInlineRuns, safeLink } from "@/lib/inline-format";
import { entryKind, getAppfireOptions } from "@/lib/theme-defaults";
import { referenceDemoPath } from "@/lib/theme-compatibility";
import type { Block, Entry, InlineField, Site } from "@/lib/types";
import { downloadContentBlocks, relatedEntries } from "./app-detail/app-links";
import { platformSitePath, type EntrySummary } from "./paths";

function inlineLinks(block: Block): string[] {
  if (
    block.type === "game" ||
    (block.type === "image" && !safeLink(block.url || ""))
  )
    return [];
  const fields: InlineField[] =
    block.type === "list"
      ? (block.items ?? []).map((_, index) => index)
      : block.type === "faq"
      ? ["text", "answer"]
      : ["text"];
  return fields.flatMap((field) =>
    getInlineRuns(block, field).flatMap((run) => (run.href ? [run.href] : []))
  );
}

function linkedSlug(href: string, site: Site, origin: string) {
  // getInlineRuns returns validated URLs. A fragment points back to this entry.
  if (href.startsWith("#")) return;
  const url = new URL(href, origin);
  if (
    !href.startsWith("/") &&
    url.origin !== origin &&
    url.host !== site.domain.toLowerCase() && url.hostname !== site.publicAddress?.hostname
  )
    return;
  const prefix = platformSitePath(site) + "/";
  const demoPath = site.id === "apk-arcade" && site.theme.appfire?.referenceCatalog
    ? referenceDemoPath(url.pathname)
    : undefined;
  let path: string;
  if (url.pathname.startsWith(prefix)) path = url.pathname.slice(prefix.length);
  else if (demoPath !== undefined) path = demoPath.slice(1);
  else if (site.publicAddress?.atRoot || url.hostname === site.publicAddress?.hostname)
    path = url.pathname.slice(1);
  else return;
  const [slug, child] = path.split("/");
  if (child && !["download", "amp", "versions"].includes(child)) return;
  try {
    return decodeURIComponent(slug);
  } catch {
    return;
  }
}

export function entryPageApps(
  site: Site,
  source: Entry,
  entries: EntrySummary[],
  view: "entry" | "download" | "version" | "amp" = "entry",
  origin = "http://localhost:3000"
): EntrySummary[] {
  const entry = withCategory(site.theme.appfire, source);
  const apps = entries
    .filter(
      (item) =>
        item.siteId === site.id &&
        item.status === "published" &&
        item.type === "post" &&
        item.postKind === "app"
    )
    .map((item) => withCategory(site.theme.appfire, item));
  const options = getAppfireOptions(site.theme);
  const sectionView = view === "amp" ? "entry" : view;
  const sections = appSectionsForView(options, sectionView);
  const game =
    entry.type === "post" && entryKind(entry) === "app"
      ? entry.blocks.find((block) => block.type === "game")
      : undefined;
  const blocks =
    !game || sections.includes("description")
      ? entry.blocks.filter((block) => block.type !== "game")
      : [];
  if (game && sections.includes("downloads"))
    blocks.push(...downloadContentBlocks(game, options.installHelp));
  for (const box of contentBoxesForView(options, entry, sectionView))
    blocks.push(...box.blocks);

  const linked = new Set(
    blocks.flatMap(inlineLinks).map((href) => linkedSlug(href, site, origin))
  );
  const current = apps.find((app) => app.id === entry.id);
  const related =
    game && sections.includes("related")
      ? relatedEntries(entry, apps, options)
      : [];
  const shown = [
    ...(current ? [current] : []),
    ...related,
    ...apps.filter((app) => linked.has(app.slug)),
  ];
  return [...new Map(shown.map((app) => [app.id, app])).values()];
}
