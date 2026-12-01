import "server-only";
import { directoryState } from "@/components/public/directory-state";
import { entryPageApps } from "@/components/public/entry-page-apps";
import { appOrigin } from "@/components/public/PublicMetadata";
import type { DirectoryTarget, EntrySummary } from "@/components/public/paths";
import { getPublishedEntry } from "@/lib/public-catalog";
import type { Site } from "@/lib/types";

export async function directoryContent(site: Site, entries: EntrySummary[], target: DirectoryTarget) {
  const source = target.q && target.from && target.view !== "gate"
    ? await getPublishedEntry(site.id, target.from)
    : null;
  const scope = source && target.view !== "gate"
    ? entryPageApps(site, source, entries, target.view ?? "entry", appOrigin(site))
    : undefined;
  return directoryState(site, entries, target, scope);
}
