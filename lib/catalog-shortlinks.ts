import type { Site } from "./types";
import { httpsAddress, publishingOptions } from "./publishing-options";
export function destinationKey(url: string) {
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(url))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  return hash.toString(36);
}
export function requiresDownloadGate(site: Site) {
  return Boolean(
    site.connectedReader &&
      site.theme.appfire?.publishing?.recaptchaDownloads
  );
}
export function isCatalogGateUrl(site: Site, url: string) {
  const prefix = "/gate/" + encodeURIComponent(site.slug) + "/";
  return (
    url.startsWith(prefix) && /^[a-z0-9]{1,13}$/.test(url.slice(prefix.length))
  );
}
export function catalogDownloadUrl(site: Site, url: string) {
  if (requiresDownloadGate(site) && isCatalogGateUrl(site, url)) return url;
  const safe = httpsAddress(url);
  if (!safe) return "";
  if (requiresDownloadGate(site))
    return (
      "/gate/" + encodeURIComponent(site.slug) + "/" + destinationKey(safe)
    );
  return publishingOptions(site.theme.appfire?.publishing).shortLinks
    ? "/l/" + encodeURIComponent(site.slug) + "/" + destinationKey(safe)
    : safe;
}
