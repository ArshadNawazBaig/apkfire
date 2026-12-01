import {
  errorResponse,
  privateHeaders,
  neonConfigured,
} from "@/lib/server-config";
import { captchaConfig } from "@/lib/recaptcha-server";
import { authorizeReaderRequest } from "@/lib/reader-host";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    await authorizeReaderRequest(request);
    return Response.json(
      {
        connected: Boolean(neonConfigured()),
        v2: Boolean(captchaConfig("v2")),
        v3: captchaConfig("v3")?.key || "",
      },
      { headers: privateHeaders }
    );
  } catch (error) {
    return errorResponse(error, "/api/catalog/providers");
  }
}
