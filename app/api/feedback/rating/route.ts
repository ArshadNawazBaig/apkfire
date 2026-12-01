import { z } from "zod";
import { feedbackBody } from "@/lib/feedback";
import { idSchema } from "@/lib/field-validation";
import { vote, voteTotals } from "@/lib/ratings";
import {
  errorResponse,
  privateHeaders,
} from "@/lib/server-config";
import { authorizeReaderRequest } from "@/lib/reader-host";

export const dynamic = "force-dynamic";
const submission = z.object({
  siteId: idSchema,
  entryId: idSchema,
  stars: z.number().int().min(1).max(5),
});

export async function GET(request: Request) {
  try {
    const args = new URL(request.url).searchParams;
    const siteId = idSchema.parse(args.get("siteId"));
    await authorizeReaderRequest(request, { siteId });
    const totals = await voteTotals(
      siteId,
      idSchema.parse(args.get("entryId")),
    );
    return Response.json(totals, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/feedback/rating");
  }
}
export async function POST(request: Request) {
  try {
    const { siteId, entryId, stars } = submission.parse(
      await feedbackBody(request),
    );
    const origin = await authorizeReaderRequest(request, { siteId, write: true });
    const totals = await vote(
      siteId,
      entryId,
      stars,
      origin.startsWith("https://"),
    );
    return Response.json(totals, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/feedback/rating");
  }
}
