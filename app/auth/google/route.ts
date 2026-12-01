import { NextResponse } from "next/server";
import { googleLoginUrl } from "@/lib/google-oauth";
import {
  appOrigin,
  authorizeRequest,
  errorResponse,
  googleSignInEnabled,
  localLoginOrigin,
  privateHeaders,
} from "@/lib/server-config";

export async function GET(request: Request) {
  try {
    const canonical = localLoginOrigin(request.headers);
    if (canonical) return NextResponse.redirect(new URL("/auth/google", canonical), { status: 303, headers: privateHeaders });
    authorizeRequest(request);
    const origin = appOrigin(request);
    const url = googleSignInEnabled()
      ? (await googleLoginUrl(origin)) ?? new URL("/auth/problem?reason=credentials", origin)
      : new URL("/auth/problem?reason=local", origin);
    return NextResponse.redirect(url, { status: 303, headers: privateHeaders });
  } catch (error) {
    return errorResponse(error, "/auth/google");
  }
}
