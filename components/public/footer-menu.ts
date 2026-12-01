import { themeSectionEnabled } from "@/lib/theme-sections";
import type { AppfireOptions, MenuItem } from "@/lib/types";
import type { EntrySummary } from "./paths";

export function footerMenuItems(options: AppfireOptions, pages: EntrySummary[]): MenuItem[] {
  if (options.menus.footer.length) return options.menus.footer;
  const items: MenuItem[] = [];
  if (!options.referenceCatalog) {
    items.push({ id: "home", url: "/", label: "Home" }, { id: "games", url: "?section=games", label: "Games" });
    if (themeSectionEnabled(options, "blog")) items.push({ id: "blog", url: "?section=blog", label: options.labels.blog });
  }
  return [...items, ...pages.map((page) => ({ id: "page-" + page.id, url: "/" + page.slug, label: page.title }))];
}
