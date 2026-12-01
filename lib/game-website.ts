import { httpsAddress } from "./publishing-options";

const packageFile = /\.(?:apk|apks|xapk|apkm|aab|obb|zip)(?:$|[?#])/i;

/** Game buttons open webpages. Android package and archive URLs belong to file records. */
export function gamePageAddress(value?: string): string | undefined {
  const address = value && httpsAddress(value);
  if (!address) return undefined;
  const url = new URL(address);
  try {
    if (packageFile.test(decodeURIComponent(url.pathname))) return undefined;
  } catch {
    return undefined;
  }
  for (const [key, target] of url.searchParams) {
    if (/^(file|filename|download|url|path)$/i.test(key) && packageFile.test(target))
      return undefined;
  }
  return address;
}
