import { headers } from "next/headers";
import { withCategory } from "@/lib/categories";
import { plainInlineText } from "@/lib/inline-format";
import { softwareCategory } from "@/lib/software-category";
import type { Metadata } from "next";
import type { AppVersion, Entry, Site } from "@/lib/types";
import { getAppfireOptions, entryKind } from "@/lib/theme-defaults";
import { gameStoreUrl } from "./GameDetails";
import { type EntrySummary, entryPath, platformSitePath, sitePath } from "./paths";

export function appOrigin(site?: Site) {
  if (site?.publicAddress) return "https://" + site.publicAddress.hostname;
  const url = new URL(process.env.APP_ORIGIN || "http://localhost:3000");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("APP_ORIGIN must be an HTTP(S) origin");
  return url.origin;
}

export function publicUrl(site: Site, path: string) {
  const prefix = platformSitePath(site);
  if (site.publicAddress && (path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix + "?")))
    path = path.slice(prefix.length) || "/";
  return new URL(path, appOrigin(site)).href;
}

export function canonicalFor(site: Site, entry?: { slug: string; seo?: { canonical: string }; canonical?: string }) {
  const override = entry?.seo?.canonical || entry?.canonical;
  if (override) {
    try {
      const canonical = new URL(override);
      if (
        ["https:", "http:"].includes(canonical.protocol) &&
        !canonical.username &&
        !canonical.password
      )
        return canonical.href;
    } catch {
      /* The editor can leave the canonical override empty. */
    }
  }
  return publicUrl(site, entry ? entryPath(site, entry) : sitePath(site));
}

export function entryShareText(site: Site, entry: Entry) {
  const firstParagraph = entry.blocks.find((block) => block.type === "paragraph" && block.text.trim());
  return {
    title: entry.seo.shareTitle?.trim() || entry.seo.title.trim() || `${entry.title} · ${site.name}`,
    description: entry.seo.shareDescription?.trim() || entry.seo.description.trim() ||
      entry.excerpt.trim() || (firstParagraph && plainInlineText(firstParagraph).trim().slice(0, 300)) ||
      site.description.trim() || `Read ${entry.title} on ${site.name}.`,
  };
}

export function siteMetadata(
  site: Site,
  entry?: Entry,
  siteImage?: string,
): Metadata {
  const title = entry
    ? entry.seo.title || `${entry.title} · ${site.name}`
    : site.name;
  const description =
    entry?.seo.description || entry?.excerpt || site.description;
  const share = entry ? entryShareText(site, entry) : { title, description };
  const url = canonicalFor(site, entry);
  const options = getAppfireOptions(site.theme);
  const image = entry?.coverImage || siteImage || options.covers[0];
  const images = image ? [publicUrl(site, image)] : [];
  const article = entry?.type === "post";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    ...(options.favicon ? { icons: { icon: publicUrl(site, options.favicon) } } : {}),
    verification: {
      google: options.googleVerification || undefined,
      other: options.bingVerification
        ? { "msvalidate.01": options.bingVerification }
        : {},
    },
    robots: {
      index: !entry?.seo.noindex,
      follow: true,
      googleBot: {
        index: !entry?.seo.noindex,
        follow: true,
        "max-image-preview": "large",
      },
    },
    openGraph: {
      ...share,
      url,
      siteName: site.name,
      images,
      ...(article
        ? {
            type: "article",
            publishedTime: entry.publishedAt ?? entry.createdAt,
            modifiedTime: entry.updatedAt,
            authors: entry.author ? [entry.author] : [],
          }
        : { type: "website" }),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      ...share,
      images,
    },
  };
}

type Collection = { url: string; name: string };

export function gameSubpageMetadata(site: Site, entry: Entry, release?: { history: AppVersion; url: string }): Metadata {
  const base = siteMetadata(site, entry);
  const parent = entryShareText(site, entry);
  const game = entry.blocks.find((block) => block.type === "game");
  const title = release ? `${entry.title} · ${release.history.version}` : `Download links · ${entry.title}`;
  const url = release?.url ?? publicUrl(site, entryPath(site, entry) + "/download");
  const share = release ? {
    title: release.history.shareTitle?.trim() || `${parent.title} · ${release.history.version}`,
    description: release.history.shareDescription?.trim() || parent.description,
  } : {
    title: game?.downloadShareTitle?.trim() || `Download links · ${parent.title}`,
    description: game?.downloadShareDescription?.trim() || parent.description,
  };
  return {
    ...base,
    title,
    alternates: release ? { canonical: url } : base.alternates,
    robots: { index: !!release && !entry.seo.noindex && !getAppfireOptions(site.theme).noindexVersions, follow: true },
    openGraph: { ...base.openGraph, ...share, url },
    twitter: { ...base.twitter, ...share },
  };
}

export function schemaGraph(
  site: Site,
  entries: (EntrySummary & { canonical?: string })[],
  sourceEntry?: Entry,
  collection?: Collection,
) {
  const entry = sourceEntry && withCategory(site.theme.appfire, sourceEntry);
  const home = canonicalFor(site);
  const url = canonicalFor(site, entry);
  const organization = {
    "@type": "Organization",
    "@id": `${home}#publisher`,
    name: site.name,
    url: home,
  };
  const website = {
    "@type": "WebSite",
    "@id": `${home}#website`,
    url: home,
    name: site.name,
    description: site.description,
    publisher: { "@id": organization["@id"] },
  };
  if (!entry) {
    const pageUrl = collection?.url ?? home;
    const guides = [...new Map(
      entries.filter((item) => item.siteId === site.id && item.status === "published")
        .map((item) => [item.id, item]),
    ).values()];
    return [
      organization,
      website,
      {
        "@type": "CollectionPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: collection?.name ?? site.name,
        isPartOf: { "@id": website["@id"] },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: guides.map((item, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: item.title,
            url: canonicalFor(site, item),
          })),
        },
      },
    ];
  }
  const options = getAppfireOptions(site.theme);
  const kind = entryKind(entry);
  const hasDescription =
    entry.type !== "post" || kind !== "app" || !entry.blocks.some((block) => block.type === "game") || options.sections.includes("description");
  const app =
    entry.type === "post" && kind === "app"
      ? entry.blocks.find((block) => block.type === "game")
      : undefined;
  const visibleBlocks = [
    ...(hasDescription ? entry.blocks : []),
    ...(app?.downloadContent ?? []),
    ...options.permanentBoxes.flatMap((box) => box.blocks),
    ...(entry.customBoxes || []).flatMap((box) => box.blocks),
  ];
  const questions = visibleBlocks.filter(
    (block) =>
      block.type === "faq" && block.text.trim() && block.answer?.trim(),
  );
  const games = entry.blocks
    .filter((block) => block.type === "game" && block.text.trim())
    .map((block) => {
      const store = gameStoreUrl(block.storeUrl);
      const kind = softwareCategory(block, entry.category);
      return {
        "@type": kind.game
          ? ["VideoGame", "SoftwareApplication"]
          : "SoftwareApplication",
        "@id": `${url}#game-${encodeURIComponent(block.id)}`,
        name: block.text,
        ...(kind.game ? { gamePlatform: "Android" } : {}),
        applicationCategory: kind.category,
        ...(entry.coverImage ? { image: publicUrl(site, entry.coverImage) } : {}),
        ...(options.showStars &&
        block.rating !== undefined &&
        block.ratingCount &&
        block.ratingCount > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: block.rating,
                ratingCount: block.ratingCount,
                bestRating: 5,
                worstRating: 1,
              },
            }
          : {}),
        operatingSystem:
          block.android && !/android/i.test(block.android)
            ? "Android " + block.android
            : block.android || "Android",
        ...(block.publisher
          ? { publisher: { "@type": "Organization", name: block.publisher } }
          : {}),
        ...(block.version ? { softwareVersion: block.version } : {}),
        ...(store ? { installUrl: store.href } : {}),
      };
    });
  const page = {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: entry.title,
    description: entry.excerpt,
    isPartOf: { "@id": website["@id"] },
    datePublished: entry.publishedAt ?? entry.createdAt,
    dateModified: entry.updatedAt,
    breadcrumb: { "@id": `${url}#breadcrumbs` },
    ...(games.length
      ? {
          mainEntity: { "@id": games[0]["@id"] },
          about: games.map((game) => ({ "@id": game["@id"] })),
        }
      : {}),
  };
  const crumbs = {
    "@type": "BreadcrumbList",
    "@id": `${url}#breadcrumbs`,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: site.name, item: home },
      { "@type": "ListItem", position: 2, name: entry.title, item: url },
    ],
  };
  const article =
    entry.type === "post" && kind === "blog"
      ? [
          {
            "@type": "BlogPosting",
            "@id": `${url}#article`,
            mainEntityOfPage: { "@id": page["@id"] },
            headline: entry.title,
            description: entry.excerpt,
            datePublished: entry.publishedAt ?? entry.createdAt,
            dateModified: entry.updatedAt,
            ...(entry.coverImage ? { image: publicUrl(site, entry.coverImage) } : {}),
            ...(entry.author
              ? {
                  author: {
                    "@type": /editors|editorial team/i.test(entry.author)
                      ? "Organization"
                      : "Person",
                    name: entry.author,
                  },
                }
              : {}),
            publisher: { "@id": organization["@id"] },
            articleSection: entry.category || undefined,
          },
        ]
      : [];
  const faq = questions.length
    ? [
        {
          "@type": "FAQPage",
          "@id": `${url}#faq`,
          isPartOf: { "@id": page["@id"] },
          mainEntity: questions.map((block) => ({
            "@type": "Question",
            name: plainInlineText(block),
            acceptedAnswer: {
              "@type": "Answer",
              text: plainInlineText(block, "answer"),
            },
          })),
        },
      ]
    : [];
  return [organization, website, crumbs, page, ...article, ...faq, ...games];
}

export async function PublicSchema({
  site,
  entries = [],
  entry,
  collection,
}: {
  site: Site;
  collection?: Collection;
  entries?: (EntrySummary & { canonical?: string })[];
  entry?: Entry;
}) {
  const nonce = (await headers()).get("x-arcade-nonce") ?? undefined;
  const data = {
    "@context": "https://schema.org",
    "@graph": schemaGraph(site, entries, entry, collection),
  };
  return (
    <script
      nonce={nonce}
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
