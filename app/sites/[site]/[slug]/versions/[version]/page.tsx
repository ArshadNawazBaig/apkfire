import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlePage } from "@/components/public/ArticlePage";
import { appOrigin, publicUrl, siteMetadata } from "@/components/public/PublicMetadata";
import {
  versionPath,
  versionKey,
} from "@/components/public/app-detail/app-links";
import { articleCatalog } from "../../../article-catalog";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { loadEntry } from "../../../get-site";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ site: string; slug: string; version: string }>;
};
async function get({ params }: Props) {
  const { site, slug, version } = await params;
  const data = await loadEntry(site, slug);
  if (data.entry.postKind === "blog" || data.entry.type !== "post") notFound();
  const game = data.entry.blocks.find((b) => b.type === "game");
  const index =
    game?.versions?.findIndex((v) => versionKey(v) === version) ?? -1;
  const history = game?.versions?.[index];
  if (!history) notFound();
  const url = publicUrl(data.site, versionPath(data.site, data.entry, index));
  return { ...data, index, history, url };
}
export async function generateMetadata(p: Props): Promise<Metadata> {
  const { site, entry, history, url } = await get(p);
  const title = entry.title + " · " + history.version;
  return {
    ...siteMetadata(site, entry),
    title,
    alternates: { canonical: url },
    robots: {
      index: !entry.seo.noindex && !getAppfireOptions(site.theme).noindexVersions,
      follow: true,
    },
    openGraph: { title, url, siteName: site.name, type: "website" },
  };
}
export default async function History(p: Props) {
  const { site, entry, revision, index, url } = await get(p);
  return (
    <ArticlePage
      site={site}
      entry={entry}
      {...await articleCatalog(site, revision, entry, "version")}
      canonical={url}
      origin={appOrigin(site)}
      view={{ kind: "version", index }}
    />
  );
}
