import sharp from "sharp";
import {
  authorizeRequest,
  errorResponse,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import { idSchema } from "@/lib/validation";
import { mediaContextSchema, type MediaUploadContext } from "@/lib/media-context";
import { mediaDestination, storeImage, writerSession } from "@/lib/workspace";

export const runtime = "nodejs";
const MAX_FILE = 8 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    const session = await writerSession();
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.startsWith("multipart/form-data;"))
      throw new StudioError(415, "Select an image to upload.");
    const buffer = await readLimited(request, MAX_FILE + 32 * 1024);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(buffer), {
        headers: { "Content-Type": contentType },
      }).formData();
    } catch {
      throw new StudioError(400, "The upload form is invalid.");
    }
    const siteId = idSchema.parse(form.get("siteId"));
    const rawContext = form.get("context");
    let context: MediaUploadContext | undefined;
    if (rawContext !== null) {
      if (typeof rawContext !== "string" || rawContext.length > 2400)
        throw new StudioError(400, "Invalid upload location.");
      let parsed: unknown;
      try { parsed = JSON.parse(rawContext); }
      catch { throw new StudioError(400, "Invalid upload location."); }
      context = mediaContextSchema.parse(parsed);
    }
    const destination = await mediaDestination(session, siteId, context);
    const file = form.get("file");
    const alt = form.get("alt") ?? "";
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_FILE)
      throw new StudioError(400, "Choose an image up to 8 MB.");
    if (typeof alt !== "string" || alt.length > 500)
      throw new StudioError(400, "Use alt text of 500 characters or fewer.");
    const input = Buffer.from(await file.arrayBuffer());
    let bytes: Buffer;
    try {
      const settings = {
        limitInputPixels: 32_000_000,
        failOn: "error" as const,
      };
      // Check bytes ahead of decoding. Only these raster formats enter the image processor.
      const jpeg = input.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
      const png = input
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const webp =
        input.toString("ascii", 0, 4) === "RIFF" &&
        input.toString("ascii", 8, 12) === "WEBP";
      if (!jpeg && !png && !webp) throw new Error("Unsupported format");
      const decoder = sharp(input, settings);
      const meta = await decoder.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format) ||
        !meta.height ||
        !meta.width ||
        meta.height * meta.width > settings.limitInputPixels
      )
        throw new Error("Invalid image");
      bytes = await decoder
        .rotate()
        .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer();
    } catch {
      throw new StudioError(
        400,
        "Choose a valid JPG, PNG or WebP image under 32 megapixels.",
      );
    }
    const basename =
      file.name
        .split(/[\\/]/)
        .pop()
        ?.replace(/[\x00-\x1f\x7f]/g, "")
        .trim()
        .slice(0, 180) || "Image";
    const state = await storeImage(session, siteId, bytes, basename, alt, destination, request.headers.get("prefer") === "return=changes");
    return Response.json(state, { headers: privateHeaders, status: 201 });
  } catch (error) {
    return errorResponse(error, "/api/media");
  }
}
