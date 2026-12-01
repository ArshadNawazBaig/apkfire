import { publicDestination } from "@/lib/public-catalog";
import { findReaderSite } from "@/app/sites/[site]/get-site";
import {
  requiresDownloadGate,
} from "@/lib/catalog-shortlinks";
import {
  errorResponse,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import { verifyCaptcha } from "@/lib/recaptcha-server";
import { authorizeReaderRequest } from "@/lib/reader-host";
export const dynamic = "force-dynamic";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ site: string; key: string }> }
) {
  try {
    const { site, key } = await params;
    const origin = await authorizeReaderRequest(request, { slug: site, write: true });
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new StudioError(415, "Send the verification response as JSON.");
    const body = await readLimited(request, 12_000);
    let token: unknown;
    try {
      token = JSON.parse(body.toString("utf8"))?.token;
    } catch {
      throw new StudioError(400, "Send a verification response.");
    }
    if (typeof token !== "string" || !token || token.length > 8192)
      throw new StudioError(400, "Complete verification and try again.");
    const data = await findReaderSite(site);
    const url =
      data &&
      requiresDownloadGate(data.site) &&
      (await publicDestination(data.site.id, key));
    if (!url) throw new StudioError(404, "This download is unavailable.");
    await verifyCaptcha(
      "v2",
      token,
      new URL(origin).hostname
    );
    return Response.json({ url }, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/gate/[site]/[key]/verify");
  }
}
