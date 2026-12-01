import { themeSectionEnabled } from "./theme-sections";
import { DEFAULT_THEME_NAME, referenceBranding } from "./theme-defaults";
import type { AppfireOptions, FooterColumn } from "./types";

export const footerColumnKinds = [
  "latest", "mostViewed", "categories", "selectedApps", "text", "about", "links",
] as const;

export function footerCredit(options: AppfireOptions, siteName: string) {
  const text = options.footerText || siteName;
  const demoCredit = options.referenceCatalog && text === referenceBranding.footerText;
  const url = options.footerCreditUrl ?? "";
  return {
    prefix: demoCredit && url ? "© Copyright 2025 - " : "",
    label: demoCredit && url ? `${DEFAULT_THEME_NAME} Theme` : text,
    url,
  };
}

export function getFooterColumns(options: AppfireOptions): FooterColumn[] {
  if (options.footerColumns !== undefined) return options.footerColumns;
  if (!options.referenceCatalog) {
    return [{ kind: "about" }, { kind: "categories" }, { kind: "links" }];
  }
  const columns: FooterColumn[] = [];
  if (themeSectionEnabled(options, "latest")) columns.push({ kind: "latest", limit: 3 });
  columns.push({ kind: "mostViewed", limit: 3 }, { kind: "categories" });
  return columns;
}

export function footerColumnTitle(column: FooterColumn, options: AppfireOptions, siteName: string) {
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
