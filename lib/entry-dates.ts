import type { Entry } from "./types";

export function timestampEntry(entry: Entry, previous?: Entry): Entry {
  // Distinct revisions must also have distinct optimistic concurrency tokens.
  const timestamp = Math.max(
    Date.now(),
    previous ? Date.parse(previous.updatedAt) + 1 : 0,
  );
  const updatedAt = new Date(timestamp).toISOString();
  const publishedAt =
    previous?.publishedAt ||
    (previous?.status === "published" ? previous.createdAt : undefined) ||
    (entry.status === "published" ? updatedAt : undefined);
  return {
    ...entry,
    createdAt: previous?.createdAt || updatedAt,
    publishedAt,
    updatedAt,
  };
}
