import { directoryContent } from "@/app/sites/[site]/directory-content";
import { findReaderSite } from "@/app/sites/[site]/get-site";
import { readDirectoryTarget } from "@/components/public/paths";
import { getPublishedCards } from "@/lib/public-catalog";
import { errorResponse, privateHeaders, StudioError } from "@/lib/server-config";
import { getAppfireOptions } from "@/lib/theme-defaults";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const slug = params.get("site") ?? "";
    const target = readDirectoryTarget(Object.fromEntries(params));
    if (!/^[a-z0-9-]{1,140}$/.test(slug) || !target.page)
      throw new StudioError(400, "Choose a website and a result page.");

    const record = await findReaderSite(slug);
    if (!record || !getAppfireOptions(record.site.theme).infiniteScroll)
      throw new StudioError(404, "Website or page not found.");
    if (record.site.connectedReader && params.get("revision") !== record.revision)
      throw new StudioError(409, "The catalog has changed. Open the next page to continue.");

    const cards = await getPublishedCards(record.site.id, record.revision);
    const state = await directoryContent(record.site, cards, target);
    if (!state.showList || !state.categoryExists || !state.taxonomyExists || target.page > state.totalPages)
      throw new StudioError(404, "Website or page not found.");
    return Response.json({ entries: state.visible, totalPages: state.totalPages }, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/catalog/page");
  }
}
