import { getPostSidebarWidgets } from "@/lib/post-sidebar";
import { getFooterColumns } from "@/lib/footer";
import { getAppfireOptions } from "@/lib/theme-defaults";
import type { PostSidebarKind, Site } from "@/lib/types";
import { footerApps } from "./footer-data";
import { sidebarApps, sidebarTags } from "./sidebar-data";
import type { EntrySummary } from "./paths";

// Cards that supply a visible navigation link, category, footer or sidebar widget.
// Keep catalog order for tie breaks and category names with equivalent slugs.
export function frameCatalog(
  site: Site,
  published: EntrySummary[],
  {
    postKind,
    blog,
    sidebar = true,
    shown = [],
  }: {
    postKind?: PostSidebarKind;
    blog?: boolean;
    sidebar?: boolean;
    shown?: EntrySummary[];
  } = {}
) {
  const options = getAppfireOptions(site.theme);
  const ids = new Set(shown.map((entry) => entry.id));
  const menus = new Set(
    Object.values(options.menus)
      .flat()
      .map((item) =>
        item.url
          .trim()
          .split(/[?#]/)[0]
          .replace(/^\/+|\/+$/g, "")
      )
  );
  const categories = new Set<string>();
  const apps: EntrySummary[] = [];
  for (const entry of published) {
    const group = `${entry.postKind}\0${entry.category}`;
    if (
      entry.type === "page" ||
      menus.has(entry.slug) ||
      !categories.has(group)
    )
      ids.add(entry.id);
    if (entry.type === "post") {
      categories.add(group);
      if (entry.postKind === "app") apps.push(entry);
    }
  }
  for (const column of getFooterColumns(options)) {
    if (column.kind === "latest" || column.kind === "mostViewed" || column.kind === "selectedApps") {
      for (const item of footerApps(apps, column, options)) ids.add(item.id);
    }
  }

  let tags: string[] | undefined;
  if (sidebar) {
    const widgets = getPostSidebarWidgets(
      postKind ? options : { ...options, postSidebars: undefined },
      postKind ?? (blog ? "blog" : "app")
    );
    const tagWidgets = widgets.filter((widget) => widget.kind === "tags");
    if (tagWidgets.length) {
      const tagLimit = Math.max(
        ...tagWidgets.map((widget) => widget.limit ?? Infinity)
      );
      tags = sidebarTags(options, published, apps, Boolean(postKind)).slice(
        0,
        tagLimit
      );
    }
    for (const widget of widgets) {
      if (!["categories", "ad", "text", "tags"].includes(widget.kind)) {
        for (const item of sidebarApps(
          apps,
          widget,
          options,
          Boolean(postKind)
        ))
          ids.add(item.id);
      }
    }
  }
  return {
    entries: published.filter((entry) => ids.has(entry.id)),
    sidebarTags: tags,
  };
}
