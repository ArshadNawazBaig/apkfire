import { NextResponse } from "next/server";
import { endAdminSession } from "@/lib/neon-auth";
import {
  appOrigin,
  authorizeRequest,
  errorResponse,
  neonConfigured,
  privateHeaders,
} from "@/lib/server-config";

export async function POST(request: Request) {
  try {
    authorizeRequest(request, true);
    if (neonConfigured()) await endAdminSession();
    return NextResponse.redirect(new URL("/", appOrigin(request)), {
      status: 303,
      headers: privateHeaders,
    });
  } catch (error) {
    return errorResponse(error, "/auth/signout");
  }
}
