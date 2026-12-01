import { appOrigin } from "@/components/public/PublicMetadata";
import { entryPageApps } from "@/components/public/entry-page-apps";
import { frameCatalog } from "@/components/public/frame-catalog";
import { getPublishedCards } from "@/lib/public-catalog";
import { entryKind } from "@/lib/theme-defaults";
import type { Entry, Site } from "@/lib/types";

export async function articleCatalog(
  site: Site,
  revision: string,
  entry: Entry,
  view: "entry" | "version" | "download"
) {
  const cards = await getPublishedCards(site.id, revision);
  const shown = entryPageApps(site, entry, cards, view, appOrigin(site));
  return frameCatalog(site, cards, {
    postKind: entry.type === "post" ? entryKind(entry) : undefined,
    shown,
  });
}
