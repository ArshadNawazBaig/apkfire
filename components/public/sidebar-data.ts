import type { AppfireOptions, PostSidebarWidget } from "@/lib/types";
import { canonicalReferenceId } from "@/lib/theme-compatibility";
import type { EntrySummary } from "./paths";
import {
  authoredApp,
  entriesInOrder,
  referenceOrder,
} from "./reference-directory";

function orderedSidebarApps(
  apps: EntrySummary[],
  widget: PostSidebarWidget,
  options: AppfireOptions,
  post: boolean
): EntrySummary[] {
  const { kind } = widget;
  if (kind === "selectedApps") return entriesInOrder(apps, widget.appIds ?? []);
  if (kind === "latest")
    return [...apps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (kind === "mostViewed")
    return options.referenceCatalog
      ? entriesInOrder(apps, referenceOrder.sidebarMostViewed)
      : [];

  const metric = kind === "mostRated" ? "ratingCount" : "rating";
  const preset = options.referenceCatalog
    ? kind === "mostRated"
      ? referenceOrder.sidebarTopRated
      : referenceOrder.sidebarBestRated
    : [];
  if (!post && options.referenceCatalog) return entriesInOrder(apps, preset);
  const position = new Map(preset.map((id, index) => [id, index]));
  return apps
    .filter((app) => typeof app.game?.[metric] === "number")
    .sort(
      (a, b) =>
        (b.game?.[metric] ?? 0) - (a.game?.[metric] ?? 0) ||
        (position.get(canonicalReferenceId(a.id)) ?? preset.length) -
          (position.get(canonicalReferenceId(b.id)) ?? preset.length)
    );
}

export function sidebarApps(
  apps: EntrySummary[],
  widget: PostSidebarWidget,
  options: AppfireOptions,
  post: boolean
) {
  const limit =
    widget.limit ?? (widget.kind === "selectedApps" ? undefined : 5);
  return orderedSidebarApps(apps, widget, options, post).slice(0, limit);
}

export function sidebarTags(
  options: AppfireOptions,
  published: EntrySummary[],
  apps: EntrySummary[],
  post: boolean
) {
  const tagEntries = options.referenceCatalog
    ? apps.filter(authoredApp)
    : published;
  const siteTags = [...new Set(tagEntries.flatMap((e) => e.tags ?? []))].sort(
    (a, b) => a.localeCompare(b)
  );
  return options.referenceCatalog
    ? [...new Set([...referenceOrder.sidebarTags, ...(post ? siteTags : [])])]
    : siteTags;
}
