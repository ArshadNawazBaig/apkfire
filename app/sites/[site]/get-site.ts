import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import {
  getPublicSite,
  getPublishedCards,
  getPublishedEntry,
} from "@/lib/public-catalog";
import { readerEntry } from "@/lib/reader-entry";
import { publishingOptions } from "@/lib/publishing-options";
import { readerHost } from "@/lib/reader-host";
import { neonConfigured } from "@/lib/server-config";

export const requestSiteBinding = cache(async () => {
  const incoming = await headers();
  return readerHost(incoming.get("host"));
});

export const findReaderSite = cache(async (slug: string) => {
  const binding = await requestSiteBinding();
  if (binding && binding.slug !== slug) return null;
  const record = await getPublicSite(slug);
  if (!record || (binding && (record.site.id !== binding.siteId || record.hostname !== binding.hostname)))
    return null;
  const connected = neonConfigured();
  const hostname = record.hostname;
  // Only the server needs the complete list of directory preview overrides.
  const { directoryShares, ...theme } = record.site.theme;
  const options = theme.appfire;
  const covers = options?.covers.filter(Boolean).slice(0, 5) ?? [];
  // Publisher-only import settings and file-server URL templates stay on the server.
  const publishing = publishingOptions(options?.publishing);
  const publicTheme = options ? {
    ...theme,
    appfire: {
      ...options,
      publishing: publishingOptions({
        shortLinks: publishing.shortLinks,
        showOriginal: publishing.showOriginal,
        recaptchaReports: publishing.recaptchaReports,
        recaptchaDownloads: publishing.recaptchaDownloads,
      }),
    },
  } : theme;
  return {
    ...record,
    directoryShares,
    site: {
      ...record.site,
      theme: publicTheme,
      connectedReader: connected,
      readerCover: covers[Math.floor(Math.random() * covers.length)],
      publicAddress: hostname
        ? { hostname, atRoot: Boolean(binding) }
        : undefined,
    },
  };
});

export async function loadSite(slug: string) {
  const record = await findReaderSite(slug);
  if (!record) notFound();
  return record;
}

export async function loadDirectory(slug: string) {
  const { site, revision, directoryShares } = await loadSite(slug);
  return { site, revision, directoryShares, entries: await getPublishedCards(site.id, revision) };
}

export const loadEntry = cache(async (siteSlug: string, entrySlug: string) => {
  const record = await loadSite(siteSlug);
  const entry = await getPublishedEntry(record.site.id, entrySlug);
  if (!entry) notFound();
  return { ...record, entry: readerEntry(record.site, entry) };
});
