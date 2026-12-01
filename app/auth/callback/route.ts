import { NextResponse } from "next/server";
import { googleCallback } from "@/lib/google-oauth";
import { startAdminSession } from "@/lib/neon-auth";
import {
  appOrigin,
  authorizeRequest,
  errorResponse,
  neonConfigured,
  privateHeaders,
} from "@/lib/server-config";

export async function GET(request: Request) {
  try {
    authorizeRequest(request);
    const origin = appOrigin(request);
    const identity = neonConfigured()
      ? await googleCallback(origin, new URL(request.url).searchParams)
      : "local";
    let destination = "/";
    if (typeof identity === "string")
      destination = "/auth/problem?reason=" + identity;
    else if (!(await startAdminSession(identity)))
      destination = "/auth/problem?reason=denied";
    return NextResponse.redirect(new URL(destination, origin), {
      status: 303,
      headers: { ...privateHeaders, "Referrer-Policy": "no-referrer" },
    });
  } catch (error) {
    return errorResponse(error, "/auth/callback");
  }
}
