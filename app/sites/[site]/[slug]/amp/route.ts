import { getPublishedEntry, getPublishedCards } from "@/lib/public-catalog";
import { readerEntry } from "@/lib/reader-entry";
import { findReaderSite } from "../../get-site";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { canonicalFor } from "@/components/public/PublicMetadata";
import { renderAmpDocument } from "@/components/public/amp/AmpDocument";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ site: string; slug: string }> },
) {
  const { site: siteSlug, slug } = await params;
  const data = await findReaderSite(siteSlug);
  const entry = data && getAppfireOptions(data.site.theme).amp && await getPublishedEntry(data.site.id, slug);
  if (!data || !entry)
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  const canonical = canonicalFor(data.site, entry);
  return new Response(renderAmpDocument({ site: data.site, entry: readerEntry(data.site, entry), entries: await getPublishedCards(data.site.id, data.revision) }), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      Link: `<${canonical}>; rel="canonical"`,
    },
  });
}
