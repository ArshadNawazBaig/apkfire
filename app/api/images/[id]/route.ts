import {
  authorizeRequest,
  errorResponse,
  StudioError,
  neonConfigured,
} from "@/lib/server-config";
import { localDatabase, localImage } from "@/lib/local-store";
import { idSchema } from "@/lib/field-validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

async function serveImage(request: Request, { params }: Context) {
  try {
    authorizeRequest(request);
    if (neonConfigured())
      throw new StudioError(404, "Image could not be found.");
    const id = idSchema.parse((await params).id);
    // An upload receives a new ID. Edits to alt text don't change the image bytes.
    const etag = `"${id}"`;
    const headers = new Headers({
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-cache",
      "Cross-Origin-Resource-Policy": "same-origin",
      ETag: etag,
    });
    const validators = request.headers
      .get("if-none-match")
      ?.split(",")
      .map((tag) => tag.trim());
    const unchanged = validators?.some(
      (tag) => tag === "*" || tag.replace(/^W\//, "") === etag,
    );
    if (request.method === "HEAD" || unchanged) {
      const row = localDatabase()
        .prepare("SELECT length(bytes) AS size FROM images WHERE id=?")
        .get(id);
      if (!row) throw new StudioError(404, "Image could not be found.");
      if (unchanged) return new Response(null, { status: 304, headers });
      headers.set("Content-Length", String(row.size));
      return new Response(null, { headers });
    }
    const bytes = localImage(id);
    if (!bytes) throw new StudioError(404, "Image could not be found.");
    headers.set("Content-Length", String(bytes.byteLength));
    return new Response(new Uint8Array(bytes), { headers });
  } catch (error) {
    return errorResponse(error, "/api/images/[id]");
  }
}

export { serveImage as GET, serveImage as HEAD };
