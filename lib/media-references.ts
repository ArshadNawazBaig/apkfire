import type { ContentBox, Entry, Site } from "./types";

function boxImages(boxes: ContentBox[] = []) {
  return boxes.flatMap((box) => box.blocks.map((block) => block.url || ""));
}

export function entryImages(entry: Entry): string[] {
  return [
    entry.coverImage,
    ...boxImages(entry.customBoxes),
    ...entry.blocks.flatMap((block) => [
      block.url || "",
      ...(block.screenshots || []).map((shot) => shot.url),
      ...(block.downloadContent || []).map((item) => item.url || ""),
    ]),
  ].filter(Boolean);
}

export function themeImages(site: Site): string[] {
  const theme = site.theme.appfire;
  if (!theme) return [];
  return [
    theme.logo,
    theme.footerLogo ?? "",
    theme.favicon,
    ...theme.covers,
    ...boxImages(theme.permanentBoxes),
    ...Object.values(theme.ads).flatMap((banner) => [
      banner.desktop,
      banner.mobile,
    ]),
  ].filter(Boolean);
}
