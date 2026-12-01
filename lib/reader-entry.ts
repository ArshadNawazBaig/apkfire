import { catalogDownloadUrl, requiresDownloadGate } from "./catalog-shortlinks";
import type { Block, Entry, Site } from "./types";

function readerBlock(site: Site, block: Block): Block {
  if (block.type !== "game") return block;
  return {
    ...block,
    downloads: block.downloads?.map((link) => ({
      ...link,
      url: catalogDownloadUrl(site, link.url),
    })),
    versions: block.versions?.map((version) => ({
      ...version,
      url: version.url ? catalogDownloadUrl(site, version.url) : "",
    })),
  };
}

// Only the server-side resolver needs the publisher's raw file destinations.
export function readerEntry(site: Site, entry: Entry): Entry {
  if (!requiresDownloadGate(site)) return entry;
  return { ...entry, blocks: entry.blocks.map((b) => readerBlock(site, b)) };
}
