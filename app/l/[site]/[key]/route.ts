import { publicDestination } from "@/lib/public-catalog";
import { findReaderSite } from "@/app/sites/[site]/get-site";
import {
  requiresDownloadGate,
} from "@/lib/catalog-shortlinks";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ site: string; key: string }> }
) {
  const { site, key } = await params;
  const data = await findReaderSite(site);
  const url =
    data?.site.theme.appfire?.publishing?.shortLinks &&
    (await publicDestination(data.site.id, key));
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
  };
  if (url && data && requiresDownloadGate(data.site))
    return new Response(null, {
      status: 302,
      headers: {
        ...headers,
        Location: "/gate/" + encodeURIComponent(site) + "/" + key,
      },
    });
  return url
    ? new Response(null, {
        status: 302,
        headers: { ...headers, Location: url },
      })
    : new Response(null, { status: 404, headers });
}
