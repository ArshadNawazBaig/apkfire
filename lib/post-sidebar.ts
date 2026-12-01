import type { AppfireOptions, PostSidebarKind, PostSidebarWidget } from "./types";

export const postWidgetKinds = [
  "categories",
  "mostRated",
  "mostViewed",
  "bestRated",
  "latest",
  "tags",
  "ad",
  "selectedApps",
  "text",
] as const;

export const maxPostWidgetItems = 50;

export function getPostSidebarWidgets(
  options: AppfireOptions,
  kind: PostSidebarKind,
): PostSidebarWidget[] {
  const saved = options.postSidebars?.[kind];
  if (saved !== undefined) return saved;

  if (!options.referenceCatalog) {
    return [
      { kind: "categories" },
      { kind: "bestRated", limit: 5 },
      { kind: "ad" },
      { kind: "latest", limit: 5 },
    ];
  }
  if (kind === "blog") return [{ kind: "mostViewed", limit: 5 }, { kind: "ad" }];
  return [
    { kind: "categories" },
    { kind: "mostRated", limit: 5 },
    { kind: "mostViewed", limit: 5 },
    { kind: "bestRated", limit: 5 },
    { kind: "tags" },
    { kind: "ad" },
  ];
}

export function postWidgetTitle(widget: PostSidebarWidget, options: AppfireOptions): string {
  const headings = {
    categories: "Categories",
    mostRated: "Most rated apps",
    mostViewed: "Most viewed Apps",
    bestRated: options.referenceCatalog ? "Best rated apps" : options.labels.topRated,
    latest: options.labels.latest,
    tags: "Tags",
    ad: "Sidebar advertisement",
    selectedApps: "Selected apps",
    text: "Text",
  };
  return widget.title?.trim() || headings[widget.kind];
}
