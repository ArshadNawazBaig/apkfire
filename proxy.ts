import { randomBytes } from "node:crypto";
import { ampContentPolicy, documentContentPolicy } from "@/lib/content-policy";
import { NextRequest, NextResponse } from "next/server";
import { readerHost } from "@/lib/reader-host";
import { StudioError } from "@/lib/server-config";

function unavailable(status = 404) {
  return new Response(
    status === 404
      ? "Website or page not found."
      : "Website temporarily unavailable.",
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

const readerFiles = new Set(["/robots.txt", "/sitemap.xml", "/icon.svg", "/brand.svg"]);
const authEndpoints = new Set(["/auth/google", "/auth/callback", "/auth/signout"]);

function isPageRequest(path: string) {
  return !readerFiles.has(path) && !authEndpoints.has(path)
    && !["/api/", "/_next/", "/l/"].some((prefix) => path.startsWith(prefix));
}

function renderPage(headers: Headers, amp: boolean) {
  // Next reads this request header to nonce its initial scripts and streamed chunks.
  const responseHeaders = new Headers();
  if (process.env.NODE_ENV === "production") {
    const nonce = randomBytes(24).toString("base64");
    const policy = amp ? ampContentPolicy : documentContentPolicy(nonce);
    if (!amp) headers.set("x-arcade-nonce", nonce);
    headers.set("Content-Security-Policy", policy);
    responseHeaders.set("Content-Security-Policy", policy);
  }
  return NextResponse.next({ request: { headers }, headers: responseHeaders });
}

export async function proxy(request: NextRequest) {
  try {
    const binding = await readerHost(request.headers.get("host"));
    const headers = new Headers(request.headers);
    const routeHeader = "x-arcade-reader-site";
    headers.delete(routeHeader);
    headers.delete("x-arcade-nonce");
    headers.delete("Content-Security-Policy");
    headers.delete("Content-Security-Policy-Report-Only");
    const upstream = { request: { headers } };
    const path = request.nextUrl.pathname;
    const read = request.method === "GET" || request.method === "HEAD";
    if (!binding) {
      if (read && isPageRequest(path))
        return renderPage(headers, /^\/sites\/[^/]+\/[^/]+\/amp$/.test(path));
      return NextResponse.next(upstream);
    }
    const write = request.method === "POST";
    if (
      (read || write) &&
      ["/api/feedback", "/api/feedback/rating"].includes(path)
    )
      return NextResponse.next(upstream);
    if (read && (readerFiles.has(path) || ["/api/catalog/providers", "/api/catalog/page"].includes(path)))
      return NextResponse.next(upstream);

    const gate = path.match(
      /^\/(gate|l)\/([^/]+)\/([a-z0-9]{1,13})(\/verify)?$/,
    );
    if (
      gate &&
      gate[2] === binding.slug &&
      (gate[4] ? write && gate[1] === "gate" : read)
    )
      return gate[1] === "gate" && read ? renderPage(headers, false) : NextResponse.next(upstream);
    if (!read) return unavailable();
    const sitePrefix = "/sites/" + encodeURIComponent(binding.slug);
    if (path === sitePrefix || path.startsWith(sitePrefix + "/")) {
      const suffix = path.slice(sitePrefix.length);
      if (suffix.startsWith("//")) return unavailable();
      const destination = new URL("https://" + binding.hostname);
      destination.pathname = suffix || "/";
      destination.search = request.nextUrl.search;
      return NextResponse.redirect(destination, 308);
    }
    // Forward only public page shapes. Workspace, auth and private API routes
    // are never passed through or considered a fallback on a custom host.
    if (
      path.startsWith("/sites/") ||
      (path !== "/" &&
        !/^\/[a-z0-9-]+(?:\/(?:download|amp|versions\/[a-z0-9.-]+))?$/.test(
          path,
        ))
    )
      return unavailable();
    // The beforeFiles rewrite uses a relative destination so this stays inside
    // Next even when a reverse proxy and the app use different hostnames.
    headers.set(routeHeader, binding.slug);
    return renderPage(headers, /^\/[^/]+\/amp$/.test(path));
  } catch (error) {
    return unavailable(
      error instanceof StudioError && error.status === 404 ? 404 : 503,
    );
  }
}

// These directories only contain shared public artwork and compiled static files.
export const config = {
  matcher:
    "/((?!_next/static/|games/.*\\.[a-zA-Z0-9]+$|artwork/.*\\.[a-zA-Z0-9]+$|fonts/.*\\.woff2$).*)",
};
