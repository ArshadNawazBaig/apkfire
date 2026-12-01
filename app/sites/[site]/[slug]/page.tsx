import type { Metadata } from "next";
import {notFound} from "next/navigation";
import { articleCatalog } from "../article-catalog";
import { ArticlePage } from "@/components/public/ArticlePage";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { entryPath } from "@/components/public/paths";
import {
  PublicSchema,
  appOrigin,
  publicUrl,
  canonicalFor,
  siteMetadata,
} from "@/components/public/PublicMetadata";
import { loadEntry } from "../get-site";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ site: string; slug: string }>;
  searchParams: Promise<{ download?: string }>;
};
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { site: siteSlug, slug } = await params;
  const { site, entry } = await loadEntry(siteSlug, slug);
  const base = siteMetadata(site, entry);
  return (await searchParams).download === "links"
    ? {
        ...base,
        title: "Download links · " + entry.title,
        robots: { index: false, follow: true },
      }
    : base;
}
export default async function PublicEntry({ params, searchParams }: Props) {
  const { site, slug } = await params;
  const data = await loadEntry(site, slug);
  const download = (await searchParams).download === "links";
  if(download && (data.entry.type!=="post" || data.entry.postKind==="blog" || !data.entry.blocks.some(b=>b.type==="game")))notFound();
  return (
    <>
      {!download && getAppfireOptions(data.site.theme).amp && (
        <link
          rel="amphtml"
          href={
            publicUrl(data.site, entryPath(data.site, data.entry) + "/amp")
          }
        />
      )}
      {!download && <PublicSchema site={data.site} entry={data.entry} />}
      <ArticlePage
        site={data.site}
        entry={data.entry}
        {...await articleCatalog(data.site, data.revision, data.entry, download ? "download" : "entry")}
        canonical={canonicalFor(data.site, data.entry)}
        origin={appOrigin(data.site)}
        view={{ kind: download ? "download" : "entry" }}
      />
    </>
  );
}
