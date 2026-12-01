import type { Block, ContentBox, Entry, Theme } from "./types";

// Accept the previous storage key from persisted records and older open editors.
// Return only the current key so the next save writes the canonical representation.
export function currentThemeKey(theme: Theme): Theme;
export function currentThemeKey(theme: unknown): unknown;
export function currentThemeKey(theme: unknown): unknown {
  if (!theme || typeof theme !== "object" || !Object.hasOwn(theme, "appyn")) return theme;
  const { appyn, ...fields } = theme as Record<string, unknown>;
  return { ...fields, appfire: fields.appfire ?? appyn };
}

// Keep real database IDs for writes, feedback and votes. Only reference catalog
// comparisons use the new spelling for records seeded before the rename.
export function canonicalReferenceId(id: string): string {
  return id.replace(/^appyn-/, "appfire-");
}

export function referenceDemoPath(pathname: string): string | undefined {
  return /^\/(?:appfire|appyn)(\/.*|$)$/.exec(pathname)?.[1];
}

const legacyArtwork = /^\/artwork\/appyn-(?:catalog\/[a-f0-9]{18}\.(?:png|jpg|webp)|(?:logo|icon|categories)\.png|(?:demo|middle|post)-ad\.webp)$/;
export function canonicalArtworkUrl(url: string): string {
  return legacyArtwork.test(url) ? url.replace("/artwork/appyn-", "/artwork/appfire-") : url;
}

// Both spellings can still occur in stored content that references the same file.
export function artworkAliases(url: string): string[] {
  const previous = url.replace("/artwork/appfire-", "/artwork/appyn-");
  return legacyArtwork.test(previous) ? [canonicalArtworkUrl(previous), previous] : [url];
}

export function withCurrentArtwork<T extends { url: string }>(item: T): T {
  const url = canonicalArtworkUrl(item.url);
  return url === item.url ? item : { ...item, url };
}

function mapChanges<T>(items: T[], update: (item: T) => T): T[] {
  let changed: T[] | undefined;
  for (let index = 0; index < items.length; index++) {
    const next = update(items[index]);
    if (next !== items[index]) {
      changed ??= items.slice();
      changed[index] = next;
    }
  }
  return changed ?? items;
}

function blocksWithCurrentArtwork(blocks: Block[]): Block[] {
  return mapChanges(blocks, (block) => {
    const url = block.url && canonicalArtworkUrl(block.url);
    const screenshots = block.screenshots && mapChanges(block.screenshots, withCurrentArtwork);
    const downloadContent = block.downloadContent && blocksWithCurrentArtwork(block.downloadContent);
    if (url === block.url && screenshots === block.screenshots && downloadContent === block.downloadContent) return block;
    return { ...block, ...(url && { url }), ...(screenshots && { screenshots }), ...(downloadContent && { downloadContent }) };
  });
}

export function boxesWithCurrentArtwork(boxes: ContentBox[]): ContentBox[] {
  return mapChanges(boxes, (box) => {
    const blocks = blocksWithCurrentArtwork(box.blocks);
    return blocks === box.blocks ? box : { ...box, blocks };
  });
}

export function entryWithCurrentArtwork(entry: Entry): Entry {
  const coverImage = canonicalArtworkUrl(entry.coverImage);
  const blocks = blocksWithCurrentArtwork(entry.blocks);
  const customBoxes = entry.customBoxes && boxesWithCurrentArtwork(entry.customBoxes);
  if (coverImage === entry.coverImage && blocks === entry.blocks && customBoxes === entry.customBoxes) return entry;
  return { ...entry, coverImage, blocks, ...(customBoxes && { customBoxes }) };
}
