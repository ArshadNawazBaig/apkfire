import { z } from "zod";
import {
  authorizeRequest,
  errorResponse,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import { writerSession, verifySite } from "@/lib/workspace";
import { idSchema } from "@/lib/field-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const requestSchema = z.object({
  siteId: idSchema,
  packageId: z
    .string()
    .max(220)
    .regex(/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/),
  language: z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/),
});
const listing = z.object({
  "@type": z.literal("SoftwareApplication"),
  name: z.string().min(1),
  description: z.string().optional(),
  operatingSystem: z.string().optional(),
  applicationCategory: z.string().optional(),
  author: z.object({ name: z.string() }).optional(),
  aggregateRating: z
    .object({
      ratingValue: z.coerce.number().min(0).max(5),
      ratingCount: z.coerce.number().int().nonnegative(),
    })
    .optional(),
});
async function listingHtml(response: Response) {
  const reader = response.body?.getReader();
  if (!reader || !response.ok)
    throw new StudioError(422, "Google Play could not provide this listing.");
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4_000_000) {
        await reader.cancel();
        throw new StudioError(
          422,
          "The store listing exceeded the import limit."
        );
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts).toString("utf8");
}
export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    const session = await writerSession();
    const body = await readLimited(request, 8192);
    let input: unknown;
    try {
      input = JSON.parse(body.toString("utf8"));
    } catch {
      throw new StudioError(400, "Send a valid listing request.");
    }
    const { siteId, packageId, language } = requestSchema.parse(input);
    await verifySite(session, siteId);
    const url = new URL("https://play.google.com/store/apps/details");
    url.searchParams.set("id", packageId);
    const canonical = url.href;
    url.searchParams.set("hl", language);
    let html: string;
    try {
      html = await listingHtml(
        await fetch(url, {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        })
      );
    } catch (err) {
      if (err instanceof StudioError) throw err;
      throw new StudioError(
        502,
        "Google Play is unavailable. Retry later or import a local catalog."
      );
    }
    for (const match of html.matchAll(
      /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )) {
      let value;
      try {
        value = JSON.parse(match[1]);
      } catch {
        continue;
      }
      for (const item of Array.isArray(value)
        ? value
        : value?.["@graph"] ?? [value]) {
        const result = listing.safeParse(item);
        if (!result.success) continue;
        const data = result.data;
        return Response.json(
          {
            name: data.name.slice(0, 300),
            description: data.description?.slice(0, 30000),
            publisher: data.author?.name.slice(0, 150),
            android: data.operatingSystem?.slice(0, 120),
            category: data.applicationCategory?.slice(0, 120),
            rating: data.aggregateRating?.ratingValue,
            ratingCount: data.aggregateRating?.ratingCount,
            officialUrl: canonical,
          },
          { headers: privateHeaders }
        );
      }
    }
    throw new StudioError(
      422,
      "Google Play did not supply supported listing metadata for this app."
    );
  } catch (error) {
    return errorResponse(error, "/api/catalog/google-play");
  }
}
