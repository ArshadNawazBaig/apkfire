import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlePage } from "@/components/public/ArticlePage";
import { appOrigin, canonicalFor, siteMetadata } from "@/components/public/PublicMetadata";
import { articleCatalog } from "../../article-catalog";
import { loadEntry } from "../../get-site";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ site: string; slug: string }>;
  searchParams: Promise<{ start?: string | string[] }>;
};
async function get({ params }: Props) {
  const { site, slug } = await params;
  const data = await loadEntry(site, slug);
  if (
    data.entry.type !== "post" ||
    data.entry.postKind === "blog" ||
    !data.entry.blocks.some((b) => b.type === "game")
  )
    notFound();
  return data;
}
export async function generateMetadata(p: Props): Promise<Metadata> {
  const { site, entry } = await get(p);
  return {
    ...siteMetadata(site, entry),
    title: "Download links · " + entry.title,
    robots: { index: false, follow: true },
  };
}
export default async function Downloads(p: Props) {
  const [{ site, entry, revision }, { start }] = await Promise.all([
    get(p),
    p.searchParams,
  ]);
  return (
    <ArticlePage
      site={site}
      entry={entry}
      {...await articleCatalog(site, revision, entry, "download")}
      canonical={canonicalFor(site, entry)}
      origin={appOrigin(site)}
      view={{
        kind: "download",
        startWebsiteCountdown:
          start === "website"
            ? "availability"
            : start === "website-redirect"
              ? "redirect"
              : undefined,
      }}
    />
  );
}
