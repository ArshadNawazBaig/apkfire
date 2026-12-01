import { notFound, redirect } from "next/navigation";
import { directoryContent } from "./directory-content";
import type { Metadata } from "next";
import {
  resolveCategory,
  sameCategory,
  siteCategoryNames,
} from "@/lib/categories";
import type { DirectoryShare, Site } from "@/lib/types";
import { getAppfireOptions } from "@/lib/theme-defaults";
import { defaultThemeLabels, themeSectionEnabled } from "@/lib/theme-sections";
import {
  directoryPath,
  readDirectoryTarget,
  type EntrySummary,
  type DirectoryTarget,
} from "@/components/public/paths";
import { frameCatalog } from "@/components/public/frame-catalog";
import { GameDirectory } from "@/components/public/GameDirectory";
import {
  PublicSchema,
  publicUrl,
  siteMetadata,
} from "@/components/public/PublicMetadata";
import { loadDirectory } from "./get-site";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ site: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function directoryTarget(
  site: Site,
  entries: EntrySummary[],
  params: Awaited<Props["searchParams"]>,
) {
  const target = readDirectoryTarget(params);
  if (!target.category) return target;
  const name = resolveCategory(site.theme.appfire, target.category);
  if (!name) notFound();
  const kind = target.section === "blog" ? "blog" : "app";
  const posts = entries.filter(
    (entry) => entry.type === "post" && entry.postKind === kind,
  );
  const canonical =
    siteCategoryNames(site, posts).find((label) => sameCategory(label, name)) ??
    name;
  if (canonical !== target.category) {
    redirect(directoryPath(site, { ...target, category: canonical }));
  }
  return target;
}

function directoryTitle(site: Site, target: DirectoryTarget) {
  const { labels } = getAppfireOptions(site.theme);
  const searchTitle = labels.search && labels.search !== defaultThemeLabels.search
    ? labels.search
    : "Search results for";
  const label = target.q
    ? `${searchTitle} “${target.q}”`
    : target.developer ||
      target.tag ||
      target.category ||
      (target.section === "blog"
        ? labels.blog
        : target.section === "games"
          ? "Games"
          : "");
  return [label, target.page ? "Page " + target.page : "", site.name].filter(Boolean).join(" · ");
}

function directoryShareText(site: Site, target: DirectoryTarget, overrides: DirectoryShare[] = []) {
  const kind = target.q ? "search" : target.developer ? "developer" :
    target.tag ? "tag" : target.category ? "category" : target.section;
  if (!kind) {
    const heading = site.theme.shareTitle?.trim() || site.theme.heroTitle?.trim() || site.name;
    return {
      title: target.page ? `${heading} · Page ${target.page}` : heading,
      description: site.theme.shareDescription?.trim() || site.description.trim() ||
        site.theme.heroSubtitle.trim() || `Visit ${site.name}.`,
    };
  }
  const topic = target.q || target.developer || target.tag || target.category ||
    (kind === "blog" ? getAppfireOptions(site.theme).labels.blog || "Blog" : "Games");
  const rules = overrides.filter((rule) => rule.kind === kind);
  const exact = rules.find((rule) => rule.topic && (kind === "category"
    ? sameCategory(resolveCategory(site.theme.appfire, rule.topic) ?? "", topic)
    : rule.topic === topic));
  const defaults = rules.find((rule) => !rule.topic);
  const expand = (template: string) =>
    template.replace(/\{(site|topic)\}/g, (_, key) => key === "site" ? site.name : topic);
  const title = exact?.title || defaults?.title;
  const description = exact?.description || defaults?.description;
  return {
    title: title ? expand(title) + (target.page ? ` · Page ${target.page}` : "") : directoryTitle(site, target),
    description: description ? expand(description) : `Browse ${topic} on ${site.name}.`,
  };
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { site, entries, directoryShares } = await loadDirectory((await params).site);
  const target = directoryTarget(site, entries, await searchParams);
  const featured = entries
    .filter((e) => e.type === "post" && e.coverImage)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const base = siteMetadata(site, undefined, featured?.coverImage);
  const share = directoryShareText(site, target, directoryShares);
  if (
    !target.q &&
    !target.category &&
    !target.developer &&
    !target.tag &&
    !target.section &&
    !target.page
  ) {
    return {
      ...base,
      openGraph: { ...base.openGraph, ...share },
      twitter: { ...base.twitter, ...share },
    };
  }
  const title = directoryTitle(site, target);
  const url = publicUrl(site, directoryPath(site, target));
  return {
    ...base,
    title: { absolute: title },
    alternates: { canonical: url },
    openGraph: { ...base.openGraph, ...share, url },
    twitter: { ...base.twitter, ...share },
    robots: { index: !target.q, follow: true },
  };
}

export default async function PublicHome({ params, searchParams }: Props) {
  const data = await loadDirectory((await params).site),
    target = directoryTarget(data.site, data.entries, await searchParams);
  const summaries = data.entries;
  const state = await directoryContent(data.site, summaries, target);
  if (target.page || target.category || target.developer || target.tag) {
    if (
      ((target.developer || target.tag) && !state.taxonomyExists) ||
      !state.categoryExists ||
      (target.page ?? 1) > state.totalPages
    )
      notFound();
  }
  const options = getAppfireOptions(data.site.theme);
  const frame = frameCatalog(data.site, state.published, { blog: state.blog });
  const pageView = {
    published: frame.entries,
    apps: frame.entries.filter((entry) => entry.postKind === "app" && entry.type === "post"),
    blogs: state.home ? state.blogs.slice(0, options.homeBlogCount) : [],
    home: state.home, blog: state.blog, totalPages: state.totalPages, current: state.current,
    showList: state.showList, visible: state.visible, sections: state.sections,
    searchEntries: state.searchEntries,
  };
  const collectionEntries = [
    ...state.sections.featured,
    ...state.sections.topRated,
    ...(state.showList ? state.visible : []),
    ...state.sections.mods,
    ...(state.home && options.showBlog && themeSectionEnabled(options, "blog")
      ? pageView.blogs : []),
    ...state.sections.categories.flatMap((group) => group.entries),
  ];
  return (
    <>
      {!target.q && <PublicSchema
        site={data.site}
        entries={collectionEntries}
        collection={{ name: directoryTitle(data.site, target), url: publicUrl(data.site, directoryPath(data.site, target)) }}
      />}
      <GameDirectory
        site={data.site}
        key={JSON.stringify([data.site.id, target])}
        entries={[]}
        catalogRevision={data.revision}
        pageView={pageView}
        sidebarTags={frame.sidebarTags}
        initialTarget={target}
      />
    </>
  );
}
