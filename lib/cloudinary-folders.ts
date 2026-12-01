import { createHash } from "node:crypto";
import type { MediaUploadContext } from "./media-context";

export function cloudMediaPublicId(ownerId: string, siteId: string, assetId: string) {
  return `ArcadePress/${ownerId}/${siteId}/${assetId}`;
}

type FolderSite = { name: string; slug: string };

export function cloudSiteFolder({ name, slug }: FolderSite) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 140)
    throw new Error("Invalid website slug for a media folder.");
  const display = (name || slug).normalize("NFKC").replace(/[^\p{L}\p{N} -]/gu, " ")
    .replace(/\s+/g, " ").trim().replace(/-{2,}/g, "-");
  const displaySlug = display.normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (displaySlug === slug && display.length <= 100) return display;
  const suffix = createHash("sha256").update(slug).digest("hex").slice(0, 16);
  return (display.slice(0, 80).trim() || "Website") + "--" + suffix;
}

export function cloudMediaFolder(site: FolderSite, context?: MediaUploadContext) {
  const siteFolder = cloudSiteFolder(site);
  if (!context || context.kind === "library") return siteFolder + "/media";
  if (context.kind === "theme") return siteFolder + "/theme/" + context.section;

  const area = context.entryType === "page" ? "pages" : "posts";
  return [siteFolder, area, context.entryId, context.section ?? "content"].join("/");
}
