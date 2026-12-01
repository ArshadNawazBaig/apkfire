import { disabledEntryAds, entryKind, getAppfireOptions } from "./theme-defaults";
import { themeSectionEnabled } from "./theme-sections";
import type { AppSection, AppfireOptions, Block, ContentBox, Entry, Site } from "./types";

export function hasDownloadContent(blocks?: Block[]): blocks is Block[] {
  return Boolean(
    blocks?.some((block) =>
      block.type === "image"
        ? block.url?.trim()
        : block.text.trim() ||
          block.answer?.trim() ||
          block.items?.some((item) => item.trim()),
    ),
  );
}

export function withDownloadSection(sections: AppSection[]): AppSection[] {
  if (sections.includes("downloads")) return sections;
  const index = sections.findIndex(
    (name) => name === "versions" || name === "related",
  );
  const position = index < 0 ? sections.length : index;
  return [
    ...sections.slice(0, position),
    "downloads",
    ...sections.slice(position),
  ];
}

export function appSectionsForView(
  options: AppfireOptions,
  view: "entry" | "download" | "version",
): AppSection[] {
  let sections: AppSection[];
  if (view === "download") {
    const standalone = options.downloadMode === "single" ||
      (options.downloadMode === "normal" && options.combinedDownloadMode === "single");
    sections = standalone
      ? ["downloads"]
      : ["downloads", ...options.downloadSections.filter((section) => section !== "downloads")];
  } else {
    sections = withDownloadSection(view === "version" ? options.versionSections : options.sections);
  }
  return sections.filter((section) =>
    section === "versions" || section === "related" ? themeSectionEnabled(options, section) : true,
  );
}

export function themeForEntry(site: Site, entry: Entry): Site {
  const hidden = disabledEntryAds(entry);
  if (!hidden.length) return site;
  const options = getAppfireOptions(site.theme);
  const ads = { ...options.ads };
  for (const slot of hidden)
    ads[slot] = { desktop: "", mobile: "", alt: "", url: "" };
  return { ...site, theme: { ...site.theme, appfire: { ...options, ads } } };
}

export function contentBoxesForView(
  options: AppfireOptions,
  entry: Entry,
  view: "entry" | "download" | "version",
) {
  return [...options.permanentBoxes, ...(entry.customBoxes ?? [])].filter(
    (box) =>
      (view !== "download" || box.onDownload) &&
      (view !== "version" || box.onVersion),
  );
}

export function customBoxesAt(
  site: Site,
  entry: Entry,
  after: ContentBox["after"],
  view: "entry" | "download" | "version",
  shownSections?: readonly AppSection[],
) {
  const options = getAppfireOptions(site.theme);
  const sections =
    shownSections ??
    (view === "entry" && (entry.type !== "post" || entryKind(entry) !== "app")
      ? (["description"] as const)
      : appSectionsForView(options, view));
  const visible = new Set<AppSection>(sections);
  return contentBoxesForView(options, entry, view).filter(
    (box) => {
      const position =
        box.after === "top" || box.after === "bottom" || visible.has(box.after)
          ? box.after
          : "bottom";
      return position === after;
    },
  );
}
