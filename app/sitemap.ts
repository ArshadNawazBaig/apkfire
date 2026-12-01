import type { MetadataRoute } from "next";
import { getPublicSites, getSitemapEntries } from "@/lib/public-catalog";
import { canonicalFor, publicUrl } from "@/components/public/PublicMetadata";
import { findReaderSite, requestSiteBinding } from "./sites/[site]/get-site";
import { getAppfireOptions } from "@/lib/theme-defaults";
import {
  categoryKey,
  resolvedCategoryNames,
  siteCategoryNames,
} from "@/lib/categories";
import { versionKey } from "@/components/public/app-detail/app-links";
import { directoryPath, entryPath } from "@/components/public/paths";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const binding = await requestSiteBinding();
  const sites = binding ? [binding] : await getPublicSites();
  const records = await Promise.all(
    sites.map(async ({ slug }) => {
      const record = await findReaderSite(slug);
      if (!record || (!binding && record.site.publicAddress)) return null;
      return { site: record.site, entries: await getSitemapEntries(record.site.id) };
    }),
  );
  return records.flatMap((record) => {
    if (!record) return [];
    const { site, entries } = record;
    const urls: MetadataRoute.Sitemap = [{ url: canonicalFor(site) }];
    const indexable = entries.filter(
      (entry) =>
        entry.type === "post",
    );
    const games = indexable.filter((entry) => entry.postKind === "app");
    const archives: string[] = [];
    if (games.length) archives.push(directoryPath(site, { section: "games" }));
    if (indexable.some((entry) => entry.postKind === "blog"))
      archives.push(directoryPath(site, { section: "blog" }));
    const populated = new Set(
      resolvedCategoryNames(
        site.theme.appfire,
        games.flatMap((entry) => [entry.category, ...(entry.tags ?? [])]),
      ).map(categoryKey),
    );
    for (const category of siteCategoryNames(site, games))
      if (populated.has(categoryKey(category)))
        archives.push(directoryPath(site, { category }));
    for (const path of archives)
      urls.push({ url: publicUrl(site, path) });
    for (const entry of entries) {
      const url = publicUrl(site, entryPath(site, entry));
      if (
        url === canonicalFor(site, entry)
      ) {
        urls.push({ url, lastModified: entry.updatedAt });
        if (
          entry.type === "post" &&
          entry.postKind === "app" &&
          !getAppfireOptions(site.theme).noindexVersions
        ) {
          const history = entry.versions ?? [];
          history.forEach((release) =>
            urls.push({
              url: publicUrl(site, entryPath(site, entry) + "/versions/" + versionKey(release)),
              lastModified: entry.updatedAt,
            }),
          );
        }
      }
    }
    return urls;
  });
}
