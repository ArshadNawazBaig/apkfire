import { NextResponse } from "next/server";
import { endAdminSession } from "@/lib/admin-session";
import {
  appOrigin,
  authorizeRequest,
  errorResponse,
  googleSignInEnabled,
  privateHeaders,
} from "@/lib/server-config";

export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    if (googleSignInEnabled()) await endAdminSession();
    return NextResponse.redirect(new URL("/", appOrigin(request)), {
      status: 303,
      headers: privateHeaders,
    });
  } catch (error) {
    return errorResponse(error, "/auth/signout");
  }
}
