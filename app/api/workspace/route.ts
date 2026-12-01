import {
  authorizeRequest,
  errorResponse,
  privateHeaders,
  readLimited,
  StudioError,
} from "@/lib/server-config";
import { mutationSchema } from "@/lib/validation";
import { changeWorkspace, getWorkspace, writerSession } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    authorizeRequest(request);
    return Response.json(await getWorkspace(), { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/api/workspace");
  }
}

export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    const session = await writerSession();
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      throw new StudioError(415, "Send this change as JSON.");
    const body = await readLimited(request, 2 * 1024 * 1024);
    let data: unknown;
    try {
      data = JSON.parse(body.toString("utf8"));
    } catch {
      throw new StudioError(400, "The request body is invalid.");
    }
    const change = mutationSchema.parse(data);
    return Response.json(await changeWorkspace(session, change, request.headers.get("prefer") === "return=changes"), {
      headers: privateHeaders,
    });
  } catch (error) {
    return errorResponse(error, "/api/workspace");
  }
}
