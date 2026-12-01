import type { Block, Entry } from "./types";

// A client running an older editor can still save its game details. Only copy
// omitted sharing fields on releases that are present in the incoming edit.
function retainGameShares(blocks: Block[], previous?: Entry): Block[] {
  if (!previous) return blocks;
  const games = new Map(previous.blocks.filter((block) => block.type === "game").map((block) => [block.id, block]));
  return blocks.map((block) => {
    const prior = block.type === "game" && games.get(block.id);
    if (!prior) return block;
    return {
      ...block,
      downloadShareTitle: block.downloadShareTitle ?? prior.downloadShareTitle,
      downloadShareDescription: block.downloadShareDescription ?? prior.downloadShareDescription,
      versions: block.versions?.map((version) => {
        const old = prior.versions?.find((item) => item.version === version.version && item.date === version.date);
        if (!old) return version;
        return {
          ...version,
          shareTitle: version.shareTitle ?? old.shareTitle,
          shareDescription: version.shareDescription ?? old.shareDescription,
        };
      }),
    };
  });
}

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
    blocks: retainGameShares(entry.blocks, previous),
    // Older editors omit share settings. Empty strings explicitly clear them.
    seo: { ...previous?.seo, ...entry.seo },
    createdAt: previous?.createdAt || updatedAt,
    publishedAt,
    updatedAt,
  };
}
