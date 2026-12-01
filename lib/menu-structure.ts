import type { MenuItem } from "./types";

export function validMenuStructure(items: MenuItem[], nested: boolean) {
  const parents = new Map(items.map((item) => [item.id, item.parentId]));
  if (parents.size !== items.length) return false;
  return items.every((item) => {
    const seen = new Set([item.id]);
    let parent = item.parentId;
    while (parent) {
      if (!nested || seen.size >= 3 || seen.has(parent) || !parents.has(parent))
        return false;
      seen.add(parent);
      parent = parents.get(parent);
    }
    return true;
  });
}
