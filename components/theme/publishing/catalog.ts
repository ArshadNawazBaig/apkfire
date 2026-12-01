import { entrySchema } from "@/lib/validation";
import { gameWebsiteLink, secureLink, timerSeconds, websiteButtonText } from "@/lib/field-validation";
import {
  hostedFile,
  httpsAddress,
  type PublishingOptions,
} from "@/lib/publishing-options";
import type { Block, Entry, MediaAsset, Site } from "@/lib/types";
import { z } from "zod";
const newId = () => crypto.randomUUID();
const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 125)
    .replace(/-$/, "");
const listing = z.object({
  name: z.string().min(1).max(300),
  description: z.string().max(30000).optional(),
  category: z.string().max(120).optional(),
  publisher: z.string().max(150).optional(),
  version: z.string().max(80).optional(),
  android: z.string().max(120).optional(),
  officialUrl: z.string().optional(),
  liveWebsiteUrl: gameWebsiteLink.optional(),
  websiteButtonText: websiteButtonText.optional(),
  websiteRedirectDelay: timerSeconds.optional(),
  downloadFile: z.string().optional(),
  size: z.string().max(80).optional(),
  screenshots: z
    .array(z.object({ url: z.string(), alt: z.string().max(500) }))
    .max(30)
    .optional(),
  rating: z.number().min(0).max(5).optional(),
  ratingCount: z.number().int().nonnegative().optional(),
});
export type CatalogRow = {
  entry: Entry;
  expected?: string;
  action: "Create" | "Update" | "Skip";
  result?: string;
};
function packageId(entry: Entry) {
  try {
    const url = new URL(
      entry.blocks.find((b) => b.type === "game")?.storeUrl ?? ""
    );
    return url.origin === "https://play.google.com"
      ? url.searchParams.get("id")
      : null;
  } catch {
    return null;
  }
}
function baseEntry(name: string, site: Site): Entry {
  const now = new Date().toISOString();
  return {
    id: newId(),
    siteId: site.id,
    title: name,
    slug: slugify(name) || "app-" + newId().slice(0, 8),
    type: "post",
    postKind: "app",
    category: "",
    status: "draft",
    excerpt: "",
    coverImage: "",
    createdAt: now,
    updatedAt: now,
    author: "",
    blocks: [],
    seo: { title: "", description: "", canonical: "", noindex: false },
  };
}
function convert(raw: unknown, site: Site, prefs: PublishingOptions) {
  const native = entrySchema.safeParse(raw);
  if (native.success) return native.data;
  const parsed = listing.safeParse(raw);
  if (!parsed.success)
    throw new Error(
      "Each item needs a valid native entry or an app name and supported listing fields."
    );
  const app = parsed.data;
  const entry = baseEntry(app.name, site);
  const link = app.downloadFile ? hostedFile(app.downloadFile, prefs) : null;
  if (app.downloadFile && !link)
    throw new Error(
      "An imported download file needs a valid HTTPS address or a configured external server."
    );
  if (app.officialUrl && !httpsAddress(app.officialUrl))
    throw new Error("An official listing address must use HTTPS.");
  const text = app.description ?? "";
  entry.excerpt = text.slice(0, 3500);
  entry.category = app.category ?? "";
  entry.blocks = [
    {
      id: newId(),
      type: "game",
      text: app.name,
      publisher: app.publisher,
      version: app.version,
      android: app.android,
      storeUrl: app.officialUrl,
      liveWebsiteUrl: app.liveWebsiteUrl,
      websiteButtonText: app.websiteButtonText,
      websiteRedirectDelay: app.websiteRedirectDelay,
      size: app.size,
      rating: app.rating,
      ratingCount: app.ratingCount,
      screenshots: app.screenshots,
      downloads: link ? [{ label: "Download", url: link }] : [],
    },
    ...(text ? [{ id: newId(), type: "paragraph" as const, text }] : []),
  ];
  return entry;
}
function wordpress(xml: string, site: Site): Entry[] {
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(xml))
    throw new Error(
      "Upload an ordinary WordPress export without XML entities."
    );
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror") || !doc.querySelector("rss > channel"))
    throw new Error("This file is not a valid WordPress WXR export.");
  return [...doc.querySelectorAll("channel > item")].flatMap((item) => {
    const field = (name: string) =>
      [...item.children]
        .find((node) => node.localName === name)
        ?.textContent?.trim() ?? "";
    const kind = field("post_type");
    if (!["post", "page", "blog"].includes(kind) || field("status") === "trash")
      return [];
    const entry = baseEntry(field("title") || "Untitled", site);
    entry.type = kind === "page" ? "page" : "post";
    entry.postKind = "blog";
    entry.slug = slugify(field("post_name")) || entry.slug;
    entry.author = field("creator").slice(0, 150);
    entry.category = field("category").slice(0, 120);
    const template = document.createElement("template");
    template.innerHTML = field("encoded");
    const blocks: Block[] = [];
    function read(node: Node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent?.trim())
          blocks.push({
            id: newId(),
            type: "paragraph",
            text: node.textContent.trim(),
          });
        return;
      }
      if (
        !(node instanceof Element) ||
        ["SCRIPT", "STYLE", "IFRAME", "NOSCRIPT"].includes(node.tagName)
      )
        return;
      const t = node.textContent?.trim() ?? "";
      if (node.tagName === "IMG") {
        const url = httpsAddress(node.getAttribute("src") ?? "");
        if (url)
          blocks.push({
            id: newId(),
            type: "image",
            text: "",
            url,
            alt: node.getAttribute("alt") ?? "",
          });
      } else if (["UL", "OL"].includes(node.tagName)) {
        const items = [...node.children]
          .map((child) => child.textContent?.trim() || "")
          .filter(Boolean);
        if (items.length)
          blocks.push({ id: newId(), type: "list", text: "", items });
      } else if (t && /^(H[1-6]|P|BLOCKQUOTE)$/.test(node.tagName)) {
        blocks.push({
          id: newId(),
          type: node.tagName.startsWith("H")
            ? "heading"
            : node.tagName === "BLOCKQUOTE"
            ? "quote"
            : "paragraph",
          text: t,
          ...(node.tagName.startsWith("H")
            ? { level: node.tagName === "H3" ? (3 as const) : (2 as const) }
            : {}),
        });
        for (const img of node.querySelectorAll("img")) read(img);
      } else for (const child of node.childNodes) read(child);
    }
    for (const node of template.content.childNodes) read(node);
    entry.blocks = blocks;
    entry.excerpt = (
      blocks.find((b) => b.type === "paragraph")?.text ?? ""
    ).slice(0, 3500);
    return [entry];
  });
}
function normalizeMedia(entry: Entry, media: MediaAsset[]) {
  const allowed = new Set(media.map((asset) => asset.url));
  const keep = (url: string) =>
    !url.startsWith("/api/images/") || allowed.has(url);
  const keepBlock = (block: Block) =>
    block.type !== "image" || keep(block.url ?? "");
  const clean = (blocks: Block[]): Block[] =>
    blocks
      .filter(keepBlock)
      .map((block) => ({
        ...block,
        screenshots: block.screenshots?.filter((shot) => keep(shot.url)),
        downloadContent: block.downloadContent?.filter(keepBlock),
      }));
  return {
    ...entry,
    coverImage: keep(entry.coverImage) ? entry.coverImage : "",
    blocks: clean(entry.blocks),
    customBoxes: entry.customBoxes?.map((box) => ({
      ...box,
      blocks: clean(box.blocks),
    })),
  };
}
export function parseCatalog(text: string, site: Site): unknown[] {
  if (text.trimStart().startsWith("<")) return wordpress(text, site);
  const input: unknown = JSON.parse(text);
  if (Array.isArray(input)) return input;
  if (
    input &&
    typeof input === "object" &&
    "entries" in input &&
    Array.isArray(input.entries)
  )
    return input.entries;
  return [input];
}
export function planCatalog(
  input: unknown[],
  site: Site,
  existing: Entry[],
  media: MediaAsset[],
  settings: PublishingOptions,
  mod: boolean
): CatalogRow[] {
  if (!input.length || input.length > 100)
    throw new Error("Stage between 1 and 100 catalog entries at a time.");
  const rules = mod ? settings.mods : settings.imports;
  const seen = new Set<string>();
  return input.map((raw) => {
    let item = normalizeMedia(convert(raw, site, settings), media);
    if (mod && item.type === "page")
      throw new Error("The MOD importer accepts app posts.");
    item = {
      ...item,
      siteId: site.id,
      id: newId(),
      slug: (item.slug + (rules.suffix ? "-" + rules.suffix : ""))
        .slice(0, 140)
        .replace(/-$/, ""),
      status: rules.status,
      updatedAt: new Date().toISOString(),
      category: rules.category ? item.category : "",
    };
    const pkg = packageId(item);
    const old = existing.find(
      (e) => e.slug === item.slug || (pkg && packageId(e) === pkg)
    );
    let game = item.blocks.find((b) => b.type === "game");
    if (mod && !game) {
      game = { id: newId(), type: "game", text: item.title };
      item.blocks.unshift(game);
      item.postKind = "app";
    }
    if (game) {
      game.mod = mod || game.mod;
      game.screenshots = game.screenshots?.slice(0, rules.screenshots);
      if (!rules.rating) {
        delete game.rating;
        delete game.ratingCount;
      }
      if (!rules.developer) delete game.publisher;
    }
    if (old) {
      const prior = old.blocks.find((b) => b.type === "game");
      // A listing refresh includes only a subset of the fields from the editor.
      // Preserve annotations, media and release metadata absent from that source.
      if (!entrySchema.safeParse(raw).success) {
        const source = listing.parse(raw);
        const imported = game;
        if (imported && prior) {
          const merged = {
            ...prior,
            ...Object.fromEntries(
              Object.entries(imported).filter(
                ([, value]) => value !== undefined
              )
            ),
            id: prior.id,
          };
          if (!source.downloadFile) merged.downloads = prior.downloads;
          if (!source.screenshots) merged.screenshots = prior.screenshots;
          if (!mod) merged.mod = prior.mod;
          game = merged;
          const description = source.description
            ? item.blocks.filter((b) => b.type === "paragraph")
            : [];
          const content = description.length
            ? [
                ...description,
                ...old.blocks.filter(
                  (b) => b.type !== "game" && b.type !== "paragraph"
                ),
              ]
            : old.blocks.filter((b) => b.type !== "game");
          item.blocks = [game, ...content];
        }
        if (!source.description) item.excerpt = old.excerpt;
        if (!source.category || !rules.category) item.category = old.category;
        Object.assign(item, {
          seo: old.seo,
          tags: old.tags,
          customBoxes: old.customBoxes,
          disabledAds: old.disabledAds,
          coverImage: old.coverImage,
          author: old.author,
          type: old.type,
          postKind: old.postKind,
        });
      }
      Object.assign(item, {
        id: old.id,
        createdAt: old.createdAt,
        slug: old.slug,
        status: old.status,
      });
      for (const key of rules.preserve) {
        if (key === "title") item.title = old.title;
        if (key === "category") item.category = old.category;
        if (key === "cover") item.coverImage = old.coverImage;
        if (key === "description") {
          item.excerpt = old.excerpt;
          item.blocks = [
            ...(game ? [game] : []),
            ...old.blocks.filter((b) => b.type !== "game"),
          ];
        }
        if (game && prior) {
          if (key === "downloads") {
            game.downloads = prior.downloads;
            if (prior.liveWebsiteUrl !== undefined)
              game.liveWebsiteUrl = prior.liveWebsiteUrl;
            if (prior.websiteButtonText !== undefined)
              game.websiteButtonText = prior.websiteButtonText;
            if (prior.websiteRedirectDelay !== undefined)
              game.websiteRedirectDelay = prior.websiteRedirectDelay;
            if (prior.downloadContent !== undefined)
              game.downloadContent = prior.downloadContent;
            game.downloadShareTitle = prior.downloadShareTitle;
            game.downloadShareDescription = prior.downloadShareDescription;
          }
          if (key === "screenshots") game.screenshots = prior.screenshots;
          if (key === "video") game.videoUrl = prior.videoUrl;
        }
      }
      if (
        game &&
        prior &&
        rules.archiveVersion &&
        prior.version &&
        game.version &&
        prior.version !== game.version
      ) {
        const releases = [
          {
            version: prior.version,
            date: prior.updatedDate ?? "",
            size: prior.size,
            android: prior.android,
            url: prior.downloads?.[0]?.url ?? "",
          },
          ...(prior.versions ?? []),
          ...(game.versions ?? []),
        ];
        game.versions = releases
          .filter(
            (v, i) => releases.findIndex((s) => s.version === v.version) === i
          )
          .slice(0, 100);
      }
    }
    const result = entrySchema.safeParse(item);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new Error(
        item.title + " · " + issue.path.join(" / ") + " · " + issue.message
      );
    }
    const key = pkg || item.slug;
    const duplicate = seen.has(key) || seen.has(item.slug);
    seen.add(key);
    seen.add(item.slug);
    return {
      entry: result.data,
      expected: old?.updatedAt,
      action:
        duplicate || (old && rules.duplicates === "skip")
          ? "Skip"
          : old
          ? "Update"
          : "Create",
    };
  });
}
