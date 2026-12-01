import { NextResponse } from "next/server";
import { googleLoginUrl } from "@/lib/google-oauth";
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
    const url = neonConfigured()
      ? (await googleLoginUrl(origin)) ?? new URL("/auth/problem?reason=credentials", origin)
      : new URL("/auth/problem?reason=local", origin);
    return NextResponse.redirect(url, { status: 303, headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/auth/google");
  }
}
