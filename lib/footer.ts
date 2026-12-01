import { themeSectionEnabled } from "./theme-sections";
import type { AppynOptions, FooterColumn } from "./types";

export const footerColumnKinds = [
  "latest", "mostViewed", "categories", "selectedApps", "text", "about", "links",
] as const;

export function footerCredit(options: AppynOptions, siteName: string) {
  const text = options.footerText || siteName;
  const demoCredit = options.referenceCatalog && text === "© Copyright 2025 - Appyn Theme";
  const url = options.footerCreditUrl ?? (demoCredit ? "https://themespixel.net/en/theme/appyn/" : "");
  return {
    prefix: demoCredit && url ? "© Copyright 2025 - " : "",
    label: demoCredit && url ? "Appyn Theme" : text,
    url,
  };
}

export function getFooterColumns(options: AppynOptions): FooterColumn[] {
  if (options.footerColumns !== undefined) return options.footerColumns;
  if (!options.referenceCatalog) {
    return [{ kind: "about" }, { kind: "categories" }, { kind: "links" }];
  }
  const columns: FooterColumn[] = [];
  if (themeSectionEnabled(options, "latest")) columns.push({ kind: "latest", limit: 3 });
  columns.push({ kind: "mostViewed", limit: 3 }, { kind: "categories" });
  return columns;
}

export function footerColumnTitle(column: FooterColumn, options: AppynOptions, siteName: string) {
  const titles = {
    latest: options.labels.latest,
    mostViewed: "Most viewed Apps",
    categories: "Categories",
    selectedApps: "Selected apps",
    text: "Text",
    about: siteName,
    links: siteName,
  };
  return column.title?.trim() || titles[column.kind];
}
