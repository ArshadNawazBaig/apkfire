import { canonicalReferenceId } from "./theme-compatibility";
import catalog from "./fixtures/appfire-reference-catalog.json";
import sizes from "./fixtures/appfire-reference-image-sizes.json";
import { referenceFeatures } from "./appfire-reference-order";
import type { Block, Entry, MediaAsset } from "./types";

type CatalogRecord = Pick<
  Block,
  | "version"
  | "publisher"
  | "size"
  | "android"
  | "installs"
  | "releaseDate"
  | "updatedDate"
  | "price"
  | "rating"
  | "ratingCount"
  | "storeUrl"
  | "liveWebsiteUrl"
  | "versions"
  | "mod"
  | "videoUrl"
  | "downloads"
  | "news"
  | "softwareType"
> & {
  id: string;
  slug: string;
  title: string;
  icon: string;
  created: string;
  updated: string;
  categories: string[];
  tags?: string[];
  screens?: string[];
  blog?: boolean;
};

// Snapshot records stay editable through the ordinary site, entry and media APIs.
// Catalog order lives separately because the reference repeats entries across pages.
const records = catalog as CatalogRecord[];
const pubg = records.find((record) => record.id === "appfire-pubg-mobile");
const imageSizes: Record<string, number> = sizes;
const siteId = "apk-arcade";

const blogCopy: Record<string, { excerpt: string; paragraphs: string[] }> = {
  "proin-vel-gravida-felis-sit-amet-accumsan-risus": {
    excerpt:
      "How to compare an Android update with the version already on your device.",
    paragraphs: [
      "Open the app’s details in your device settings to find its installed version. A version number from a different store or region can follow a different release schedule.",
      "Before updating, read the developer’s release notes, check the minimum Android version and allow enough space for installation. Use the publisher’s listing to confirm which build is available to your device.",
    ],
  },
  "lorem-ipsum-dolor-sit-amet-consectetur-adipiscing-elit": {
    excerpt:
      "A short guide to reading an Android app listing before you install it.",
    paragraphs: [
      "Check the developer name and the package identifier in the store address when two apps have similar names. Compare the screenshots and device requirements with the features you need.",
      "Open the official store page to review the publisher’s privacy information and current pricing. The release date, download count and rating in a directory can change after an entry is published.",
    ],
  },
};

function catalogEntry(record: CatalogRecord): Entry {
  const {
    id,
    slug,
    title,
    icon,
    categories,
    tags,
    created,
    updated,
    screens,
    blog,
    ...facts
  } = record;
  const copy = blogCopy[slug];
  const excerpt =
    copy?.excerpt ??
    (id === "appfire-pubg-mobile"
      ? "【Epic battle royale masterpiece】"
      : [
          title,
          facts.publisher && `by ${facts.publisher}`,
          facts.version && `· Version ${facts.version}`,
        ]
          .filter(Boolean)
          .join(" "));
  const blocks: Block[] = blog
    ? copy.paragraphs.map((text, index) => ({
        id: `paragraph-${index + 1}`,
        type: "paragraph",
        text,
      }))
    : [
        {
          id: "game-info",
          type: "game",
          text: title,
          ...facts,
          screenshots: screens?.map((url, index) => ({
            url,
            alt: `${title} screenshot ${index + 1}`,
          })),
        },
      ];
  return {
    id,
    siteId,
    slug,
    title,
    excerpt,
    type: "post",
    postKind: blog ? "blog" : "app",
    status: "published",
    category: categories[0],
    tags: [...new Set([...categories.slice(1), ...(tags ?? [])])],
    coverImage: icon,
    author: "APK Arcade Editors",
    blocks,
    createdAt: created,
    updatedAt: updated,
    publishedAt: created,
    seo: { title, description: excerpt, canonical: "", noindex: false },
  };
}

export function referenceEntries(): Entry[] {
  return records.map(catalogEntry);
}

// Older copies have the original publisher APK but predate the website field.
export function withReferenceGameWebsite(entry: Entry): Entry {
  if (
    !pubg?.liveWebsiteUrl ||
    canonicalReferenceId(entry.id) !== pubg.id ||
    entry.type !== "post" ||
    entry.slug !== pubg.slug ||
    entry.createdAt !== pubg.created ||
    entry.updatedAt !== pubg.updated
  )
    return entry;
  const game = entry.blocks.find((block) => block.type === "game");
  if (
    !game ||
    game.liveWebsiteUrl !== undefined ||
    game.storeUrl !== pubg.storeUrl ||
    game.downloads?.length !== 1 ||
    game.downloads[0].url !== pubg.downloads?.[0]?.url
  )
    return entry;
  return {
    ...entry,
    blocks: entry.blocks.map((block) =>
      block === game ? { ...block, liveWebsiteUrl: pubg.liveWebsiteUrl } : block,
    ),
  };
}

export function referenceMedia(): MediaAsset[] {
  const byUrl = new Map<string, MediaAsset>();
  function add(url: string, alt: string, createdAt: string) {
    if (byUrl.has(url)) return;
    const filename = url.slice(url.lastIndexOf("/") + 1);
    byUrl.set(url, {
      id: `reference-image-${filename.split(".")[0]}`,
      siteId,
      url,
      createdAt,
      name: `${alt}.${filename.split(".").pop()}`,
      alt,
      size: imageSizes[filename],
    });
  }
  for (const record of records) {
    const { id, icon, title, created, screens } = record;
    add(icon, `${title} ${record.blog ? "cover" : "artwork"}`, created);
    const feature = referenceFeatures[id];
    if (feature) {
      add(feature.cover, `${title} feature image`, created);
      add(feature.icon, `${title} featured icon`, created);
    }
    screens?.forEach((url, index) =>
      add(url, `${title} screenshot ${index + 1}`, created),
    );
  }
  return [...byUrl.values()];
}
