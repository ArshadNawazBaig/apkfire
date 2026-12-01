import { z } from "zod";
import {
  feedbackBody,
  feedbackInbox,
  moderate,
  pageSchema,
} from "@/lib/feedback";
import {
  authorizeRequest,
  errorResponse,
  privateHeaders,
} from "@/lib/server-config";
import { idSchema } from "@/lib/validation";
import { writerSession } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const update = z.object({
  siteId: idSchema,
  id: z.uuid(),
  status: z.enum(["approved", "dismissed", "resolved"]),
  page: pageSchema,
});

export async function GET(request: Request) {
  try {
    authorizeRequest(request);
    const session = await writerSession();
    const params = new URL(request.url).searchParams;
    const items = await feedbackInbox(
      session,
      idSchema.parse(params.get("siteId")),
      pageSchema.parse(params.get("page") || 1),
    );
    return Response.json(items, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/feedback/inbox");
  }
}

export async function PATCH(request: Request) {
  try {
    authorizeRequest(request, true);
    const session = await writerSession();
    const data = update.parse(await feedbackBody(request));
    await moderate(session, data.siteId, data.id, data.status);
    return Response.json(await feedbackInbox(session, data.siteId, data.page), {
      headers: privateHeaders,
    });
  } catch (error) {
    return errorResponse(error, "/api/feedback/inbox");
  }
}
