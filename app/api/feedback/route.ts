import {
  addFeedback,
  feedbackBody,
  publicComments,
  submissionSchema,
} from "@/lib/feedback";
import { idSchema } from "@/lib/validation";
import {
  errorResponse,
  privateHeaders,
} from "@/lib/server-config";
import { authorizeReaderRequest } from "@/lib/reader-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const siteId = idSchema.parse(params.get("siteId"));
    await authorizeReaderRequest(request, { siteId });
    const comments = await publicComments(
      siteId,
      idSchema.parse(params.get("entryId")),
    );
    return Response.json(comments, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/feedback");
  }
}

export async function POST(request: Request) {
  try {
    const input = submissionSchema.parse(await feedbackBody(request));
    const origin = new URL(await authorizeReaderRequest(request, { siteId: input.siteId, write: true }));
    await addFeedback(input, origin.protocol==="https:", origin.hostname);
    return Response.json(
      { accepted: true },
      { status: 201, headers: privateHeaders },
    );
  } catch (error) {
    return errorResponse(error, "/api/feedback");
  }
}
