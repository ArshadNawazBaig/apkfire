import type { Entry, MediaAsset, Site, Workspace } from "./types";

export type WorkspaceChange =
  | { action: "saveSite"; site: Site; entries?: Entry[]; media?: MediaAsset[] }
  | { action: "deleteSite"; siteId: string }
  | { action: "saveEntry"; entry: Entry }
  | { action: "deleteEntry"; siteId: string; id: string }
  | { action: "saveMedia"; asset: MediaAsset }
  | { action: "deleteMedia"; siteId: string; id: string };

function replaceItem<T extends { id: string; siteId?: string }>(
  items: T[],
  saved: T,
) {
  const index = items.findIndex(
    (item) => item.id === saved.id && item.siteId === saved.siteId,
  );
  if (index === -1) return [saved, ...items];
  const next = items.slice();
  next[index] = saved;
  return next;
}

export function mergeWorkspaceChange(
  current: Workspace,
  change: WorkspaceChange,
): Workspace {
  switch (change.action) {
    case "saveSite":
      return {
        ...current,
        sites: replaceItem(current.sites, change.site),
        entries: change.entries
          ? [
              ...current.entries.filter(
                (entry) => entry.siteId !== change.site.id,
              ),
              ...change.entries,
            ]
          : current.entries,
        media: change.media
          ? [
              ...current.media.filter(
                (asset) => asset.siteId !== change.site.id,
              ),
              ...change.media,
            ]
          : current.media,
      };
    case "deleteSite":
      return {
        ...current,
        sites: current.sites.filter((site) => site.id !== change.siteId),
        entries: current.entries.filter(
          (entry) => entry.siteId !== change.siteId,
        ),
        media: current.media.filter((asset) => asset.siteId !== change.siteId),
      };
    case "saveEntry": {
      if (!current.sites.some((site) => site.id === change.entry.siteId))
        return current;
      const existing = current.entries.find(
        (entry) =>
          entry.siteId === change.entry.siteId && entry.id === change.entry.id,
      );
      if (
        existing &&
        Date.parse(existing.updatedAt) > Date.parse(change.entry.updatedAt)
      )
        return current;
      return {
        ...current,
        entries: replaceItem(current.entries, change.entry),
      };
    }
    case "deleteEntry":
      return {
        ...current,
        entries: current.entries.filter(
          (entry) => entry.siteId !== change.siteId || entry.id !== change.id,
        ),
      };
    case "saveMedia":
      if (!current.sites.some((site) => site.id === change.asset.siteId))
        return current;
      return { ...current, media: replaceItem(current.media, change.asset) };
    case "deleteMedia":
      return {
        ...current,
        media: current.media.filter(
          (asset) => asset.siteId !== change.siteId || asset.id !== change.id,
        ),
      };
  }
}
