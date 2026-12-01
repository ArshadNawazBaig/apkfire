import "server-only";
import { lookupVerifiedDomain } from "./domain-store";
import {
  appOrigin,
  authorizeRequest,
  loopback as isLoopbackHostname,
  StudioError,
  neonConfigured,
} from "./server-config";

/** null denotes the CMS host. All other hosts must match a verified, published binding. */
export async function readerHost(authority: string | null) {
  const host = authority?.toLowerCase();
  if (!host || !/^(?:\[[a-f0-9:]+\]|[a-z0-9.-]+)(?::[0-9]{1,5})?$/.test(host))
    throw new StudioError(404, "Website not found.");
  const configured = process.env.APP_ORIGIN?.trim();
  const workspace = configured ? new URL(configured) : null;
  const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(
    host,
  );
  if (!neonConfigured()) {
    if (loopback) return null;
    throw new StudioError(404, "Website not found.");
  }
  const defaultPort = workspace?.protocol === "https:" ? ":443" : ":80";
  const normalizedHost = host.endsWith(defaultPort)
    ? host.slice(0, -defaultPort.length)
    : host;
  if (workspace ? normalizedHost === workspace.host : loopback) return null;
  if (workspace && loopback && isLoopbackHostname(workspace.hostname) &&
      new URL(workspace.protocol + "//" + host).port === workspace.port) return null;
  const hostname = host.replace(/:443$/, "");
  if (hostname.includes(":") || hostname.endsWith(".") || loopback)
    throw new StudioError(404, "Website not found.");
  const binding = await lookupVerifiedDomain(hostname);
  if (!binding || binding.hostname !== hostname)
    throw new StudioError(404, "Website not found.");
  return binding;
}

export async function authorizeReaderRequest(
  request: Request,
  scope: { siteId?: string; slug?: string; write?: boolean } = {},
) {
  const binding = await readerHost(request.headers.get("host"));
  if (!binding) {
    authorizeRequest(request, scope.write);
    return appOrigin(request);
  }
  if (
    (scope.siteId !== undefined && scope.siteId !== binding.siteId) ||
    (scope.slug !== undefined && scope.slug !== binding.slug)
  )
    throw new StudioError(404, "Website not found.");
  const origin = "https://" + binding.hostname;
  if (
    scope.write &&
    (request.headers.get("origin") !== origin ||
      request.headers.get("sec-fetch-site") === "cross-site")
  )
    throw new StudioError(403, "Open the website in this tab and try again.");
  return origin;
}
