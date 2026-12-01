import type { AppfireOptions, ThemeLabel } from "./types";

export const themeSectionNames = {
  topRated: "Top rated apps",
  latest: "Latest apps",
  featured: "Featured apps",
  blog: "Blog",
  mods: "MOD apps",
  search: "Search",
  related: "Related apps",
  versions: "Version history",
} as const;

export const themeSectionKeys = Object.keys(themeSectionNames) as ThemeLabel[];

export const defaultThemeLabels: Record<ThemeLabel, string> = {
  ...themeSectionNames,
  latest: "Latest Apps",
  featured: "Featured Apps",
  mods: "MOD Apps",
  search: "App search",
  related: "Related Apps",
  versions: "Previous versions",
};

export function themeSectionEnabled(
  options: Pick<AppfireOptions, "removedThemeSections">,
  key: ThemeLabel,
) {
  return !options.removedThemeSections?.includes(key);
}
