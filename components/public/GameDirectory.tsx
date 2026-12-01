"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gamepad2 } from "lucide-react";
import { directoryState, visibleDirectoryApps, type DirectoryPageView } from "./directory-state";
import { resolveCategory } from "@/lib/categories";
import { getAppynOptions } from "@/lib/theme-defaults";
import {
  defaultThemeLabels,
  themeSectionEnabled,
  themeSectionNames,
} from "@/lib/theme-sections";
import type { Site } from "@/lib/types";
import {
  SiteFrame,
  ContentLink,
  DirectoryLink,
  type LocalNavigation,
} from "./SiteFrame";
import { DirectorySidebar } from "./DirectorySidebar";
import { DirectoryHero } from "./DirectoryHero";
import {
  AdBanner,
  AppGrid,
  BlogGrid,
  CategoryBar,
  CategoryIcon,
  Ribbon,
  TopApps,
} from "./DirectoryWidgets";
import {
  appTitle,
  directoryPath,
  searchScopeTarget,
  type DirectoryTarget,
  type EntrySummary,
} from "./paths";

import { referenceFeatures } from "@/lib/appyn-reference-order";

type Props = {
  site: Site;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
};

function FeaturedApps({ site, entries, navigate }: Props) {
  const o = getAppynOptions(site.theme);
  const hasHeading =
    o.labels.featured && o.labels.featured !== defaultThemeLabels.featured;
  return (
    <section
      className={hasHeading ? "ap-section" : undefined}
      aria-label={o.labels.featured}
    >
      {hasHeading && <h2>{o.labels.featured}</h2>}
      <div
        className="ap-feature-strip"
        style={{
          gridTemplateColumns: `repeat(${entries.length},minmax(min(100%, 180px), 1fr))`,
        }}
      >
        {entries.map((entry) => (
          <ContentLink
            site={site}
            entry={entry}
            navigate={navigate}
            key={entry.id}
            className="ap-feature"
          >
            {entry.featureImage && (
              <img
                className="ap-feature-art"
                src={
                  o.referenceCatalog &&
                  entry.coverImage?.startsWith("/artwork/appyn-catalog/")
                    ? referenceFeatures[entry.id]?.cover || entry.featureImage
                    : entry.featureImage
                }
                alt=""
                loading={o.lazyImages ? "lazy" : "eager"}
              />
            )}
            <span className="ap-feature-caption">
              {entry.coverImage ? (
                <span className="ap-feature-icon">
                  <img
                    src={
                      o.referenceCatalog &&
                      entry.coverImage?.startsWith("/artwork/appyn-catalog/")
                        ? referenceFeatures[entry.id]?.icon || entry.coverImage
                        : entry.coverImage
                    }
                    width={50}
                    height={50}
                    alt=""
                  />
                  <Ribbon site={site} entry={entry} />
                </span>
              ) : (
                <Gamepad2 />
              )}
              <b>{appTitle(entry)}</b>
            </span>
          </ContentLink>
        ))}
      </div>
    </section>
  );
}

function Pages({
  site,
  current,
  pages,
  target,
  navigate,
}: {
  site: Site;
  current: number;
  pages: number;
  target: DirectoryTarget;
  navigate?: LocalNavigation;
}) {
  if (pages < 2) return null;
  const numbers = [
    ...new Set([
      1,
      current - 1,
      current === pages ? current - 2 : current,
      current,
      current + 1,
      current === 1 ? 3 : current,
      pages,
    ]),
  ]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  return (
    <nav className="ap-paging" aria-label="Result pages">
      {current > 1 && (
        <DirectoryLink
          site={site}
          navigate={navigate}
          target={{ ...target, page: current - 1 }}
          label="Previous page"
        >
          « Previous
        </DirectoryLink>
      )}
      {numbers.map((n, i) => (
        <span key={n}>
          {i > 0 && n > numbers[i - 1] + 1 && <i>…</i>}
          <DirectoryLink
            site={site}
            navigate={navigate}
            target={{ ...target, page: n }}
            current={n === current}
          >
            {n}
          </DirectoryLink>
        </span>
      ))}
      {current < pages && (
        <DirectoryLink
          site={site}
          navigate={navigate}
          target={{ ...target, page: current + 1 }}
          label="Next page"
        >
          Next »
        </DirectoryLink>
      )}
    </nav>
  );
}

export function GameDirectory({
  site,
  entries,
  navigate,
  compact = false,
  initialTarget = {},
  entrySearchApps,
  pageView,
  sidebarTags,
  catalogRevision,
}: Props & {
  compact?: boolean;
  catalogRevision?: string;
  initialTarget?: DirectoryTarget;
  entrySearchApps?: EntrySummary[];
  pageView?: DirectoryPageView;
  sidebarTags?: string[];
}) {
  const o = getAppynOptions(site.theme);
  const label =
    initialTarget.category && resolveCategory(o, initialTarget.category);
  const target = label
    ? { ...initialTarget, category: label }
    : compact && initialTarget.category
      ? {}
      : initialTarget;
  const [loaded, setLoaded] = useState(1);
  const [additional, setAdditional] = useState<EntrySummary[]>([]);
  const [remainingPages, setRemainingPages] = useState<number>();
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageFailed, setPageFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);
  const {
    published,
    apps,
    blogs,
    home,
    blog,
    totalPages: firstPageCount,
    current,
    showList,
    visible: firstVisible,
    sections,
    searchEntries: firstSearchEntries,
  } = pageView ?? directoryState(site, entries, target, entrySearchApps, loaded);
  const totalPages = remainingPages ?? firstPageCount;
  const visible = additional.length ? [...firstVisible, ...additional] : firstVisible;
  const searchEntries = additional.length && !target.q
    ? visibleDirectoryApps(site, sections, visible)
    : firstSearchEntries;
  const searchTarget = searchScopeTarget(target);
  if (!target.q) {
    searchTarget.sourcePage = current > 1 ? current : undefined;
    searchTarget.throughPage =
      o.infiniteScroll && current === 1 && loaded > 1 ? loaded : undefined;
  }
  const canLoad =
    showList && o.infiniteScroll && current === 1 && loaded < totalPages;
  const sentinel = useRef<HTMLDivElement>(null);
  const nextPage = loaded + 1;
  const nextHref = directoryPath(site, { ...target, page: nextPage });
  const loadNext = useCallback(async () => {
    if (!canLoad || activeRequest.current || pageFailed) return;
    if (!pageView) {
      // Theme previews already have the editor's local catalog.
      setLoaded(nextPage);
      return;
    }
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoadingPage(true);
    try {
      const query = new URL(nextHref, window.location.origin).searchParams;
      query.set("site", site.slug);
      if (catalogRevision) query.set("revision", catalogRevision);
      const response = await fetch("/api/catalog/page?" + query, { signal: controller.signal });
      if (!response.ok) throw new Error();
      const result = await response.json() as { entries: EntrySummary[]; totalPages: number };
      if (!controller.signal.aborted) {
        setAdditional((items) => [...items, ...result.entries]);
        setRemainingPages(result.totalPages);
        setLoaded(nextPage);
      }
    } catch {
      if (!controller.signal.aborted) setPageFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoadingPage(false);
      activeRequest.current = null;
    }
  }, [canLoad, pageFailed, pageView, nextPage, nextHref, site.slug, catalogRevision]);
  useEffect(() => {
    if (!sentinel.current || !canLoad || pageFailed || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadNext();
    });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [canLoad, pageFailed, loadNext]);
  const Main = compact ? "div" : "main";
  const useSidebar = blog
    ? o.blogSidebar
      ? o.sidebar === "none"
        ? "right"
        : o.sidebar
      : "none"
    : o.sidebar;
  const searchHeading =
    o.labels.search && o.labels.search !== defaultThemeLabels.search
      ? o.labels.search
      : themeSectionNames.search;
  const common = { site, navigate },
    heading = target.q
      ? `${searchHeading}: ${target.q}`
      : target.developer ||
        target.tag ||
        target.category ||
        (blog
          ? o.labels.blog
          : target.section === "games"
            ? "Games"
            : o.labels.latest);
  const hasHero = home && site.theme.showHero;
  const Heading = hasHero ? "h2" : "h1";
  return (
    <SiteFrame
      site={site}
      entries={published}
      searchEntries={searchEntries}
      searchTarget={searchTarget}
      pages={published.filter((e) => e.type === "page")}
      navigate={navigate}
      compact={compact}
      home={home}
      hasHero={hasHero}
      target={target}
    >
      <Main
        className={`ap-directory${home ? " ap-directory-home" : " ap-directory-archive"}${blog ? " ap-directory-blog" : ""}`}
      >
        {home && !site.theme.showHero && !showList && (
          <h1 className="ap-reader-only">{site.name}</h1>
        )}
        {hasHero && (
          <DirectoryHero
            {...common}
            entries={searchEntries}
            searchTarget={searchTarget}
          />
        )}
        <div className="ap-shell-width">
          {home && sections.featured.length > 0 && (
            <FeaturedApps {...common} entries={sections.featured} />
          )}
          <AdBanner
            site={site}
            placement={
              home && (o.ads.home.desktop || o.ads.home.mobile)
                ? "home"
                : "header"
            }
          />
          {home && o.categoryBar && <CategoryBar {...common} entries={apps} />}
          <div className={`ap-directory-layout ap-sidebar-${useSidebar}`}>
            <div className="ap-directory-content">
              {home && o.homeIntro && (
                <p className="ap-body-copy">{o.homeIntro}</p>
              )}
              {home && sections.topRated.length > 0 && (
                <TopApps {...common} entries={sections.topRated} />
              )}
              {showList && (
                <section className="ap-section">
                  <Heading>
                    {target.category && (
                      <CategoryIcon site={site} category={target.category} />
                    )}{" "}
                    {heading}
                  </Heading>
                  {visible.length > 0 ? (
                    blog ? (
                      <BlogGrid {...common} entries={visible} archive />
                    ) : (
                      <AppGrid {...common} entries={visible} />
                    )
                  ) : target.q ? (
                    <p className="ap-empty">No apps on this page match your search.</p>
                  ) : o.referenceCatalog ? (
                    <p className="ap-empty">No entry</p>
                  ) : (
                    <div className="ap-no-results">
                      <Gamepad2 size={28} />
                      <p>
                        {target.category ||
                        target.developer ||
                        target.tag
                          ? "No matching entries."
                          : blog
                            ? "No blog posts have been published yet."
                            : "No apps have been published yet."}
                      </p>
                      {!home && (
                        <DirectoryLink {...common}>Back to home</DirectoryLink>
                      )}
                    </div>
                  )}
                  {canLoad && (
                    <div className="ap-load-more" ref={sentinel}>
                      {pageFailed ? (
                        <a href={nextHref}>Open page {nextPage}</a>
                      ) : (
                        <button type="button" disabled={loadingPage} onClick={loadNext}>
                          {loadingPage ? "Loading…" : "Load more"}
                        </button>
                      )}
                    </div>
                  )}
                  {(!o.infiniteScroll || current > 1) && (
                    <Pages
                      {...common}
                      current={current}
                      pages={totalPages}
                      target={target}
                    />
                  )}
                  {o.infiniteScroll && current === 1 && (
                    <noscript>
                      <Pages
                        {...common}
                        current={current}
                        pages={totalPages}
                        target={target}
                      />
                    </noscript>
                  )}
                </section>
              )}
              {home && sections.mods.length > 0 && (
                <section className="ap-section">
                  <h2>{o.labels.mods}</h2>
                  <AppGrid {...common} entries={sections.mods} />
                </section>
              )}
              {home &&
                o.showBlog &&
                themeSectionEnabled(o, "blog") &&
                blogs.length > 0 &&
                o.homeBlogCount > 0 && (
                  <section className="ap-section">
                    <h2>
                      <DirectoryLink {...common} target={{ section: "blog" }}>
                        {o.labels.blog}
                      </DirectoryLink>
                    </h2>
                    <BlogGrid
                      {...common}
                      entries={blogs.slice(0, o.homeBlogCount)}
                    />
                  </section>
                )}
              {home &&
                sections.categories.map(({ category, entries }) => (
                  <section className="ap-section" key={category}>
                    <h2>
                      <DirectoryLink {...common} target={{ category }}>
                        <CategoryIcon site={site} category={category} />
                        {category}
                      </DirectoryLink>
                    </h2>
                    <AppGrid {...common} entries={entries} />
                    <DirectoryLink
                      {...common}
                      target={{ category }}
                      className="ap-view-more"
                      label={"View more " + category + " apps"}
                    >
                      View more
                    </DirectoryLink>
                  </section>
                ))}
              {home && o.homeOutro && (
                <p className="ap-body-copy">{o.homeOutro}</p>
              )}
            </div>
            {useSidebar !== "none" && (
              <DirectorySidebar {...common} entries={published} blog={blog} tagsOverride={sidebarTags} />
            )}
          </div>
        </div>
      </Main>
    </SiteFrame>
  );
}
