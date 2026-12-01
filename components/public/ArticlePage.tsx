"use client";
import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { withCategory } from "@/lib/categories";
import type { Block, Entry, Site } from "@/lib/types";
import { entryKind, getAppfireOptions } from "@/lib/theme-defaults";
import { EditorialStory } from "./EditorialStory";
import { SiteFrame, type LocalNavigation } from "./SiteFrame";
import { AdBanner } from "./DirectoryWidgets";
import { sidebarContent } from "./DirectorySidebar";
import { DirectoryHero } from "./DirectoryHero";
import { entryPath, type EntrySummary } from "./paths";
import { entryPageApps } from "./entry-page-apps";
import { ThemeIcon } from "./ThemeIcon";
import { AppIntro } from "./app-detail/AppIntro";
import { CommentSection } from "./app-detail/ReaderFeedback";
import { appSectionsForView, themeForEntry } from "@/lib/entry-display";
import { AppSections } from "./app-detail/AppSections";
import type { WebsiteCountdownStart } from "./app-detail/app-links";
import "@/styles/app-detail.css";

export type ArticleView =
  | { kind: "entry" }
  | { kind: "download"; startWebsiteCountdown?: WebsiteCountdownStart }
  | { kind: "version"; index: number };
interface Props {
  site: Site;
  entry: Entry;
  entries: EntrySummary[];
  sidebarTags?: string[];
  navigate?: LocalNavigation;
  compact?: boolean;
  canonical?: string;
  origin?: string;
  view?: ArticleView;
}
function historicalGame(game: Block, index: number): Block {
  const version = game.versions![index];
  return {
    ...game,
    version: version.version,
    updatedDate: version.date,
    news: undefined,
    size: version.size,
    android: version.android,
    rating: undefined,
    ratingCount: undefined,
  };
}
export function ArticlePage({
  site: originalSite,
  entry: storedEntry,
  entries: storedEntries,
  sidebarTags,
  navigate,
  compact = false,
  canonical,
  origin,
  view = { kind: "entry" },
}: Props) {
  const entry = withCategory(originalSite.theme.appfire, storedEntry);
  const entries = storedEntries.map((item) =>
    withCategory(originalSite.theme.appfire, item),
  );
  const site = themeForEntry(originalSite, entry);
  const options = getAppfireOptions(site.theme);
  const [previewView, setPreviewView] = useState<ArticleView>({
    kind: "entry",
  });
  const screen = compact ? previewView : view;
  const searchTarget = {
    from: entry.slug,
    view: screen.kind === "entry" ? undefined : screen.kind,
  };
  const postKind = entry.type === "post" ? entryKind(entry) : undefined;
  const searchEntries = postKind === "app"
    ? null
    : entryPageApps(originalSite, storedEntry, storedEntries, screen.kind, origin);
  const root = useRef<HTMLDivElement>(null);
  const original = postKind === "app"
    ? entry.blocks.find((b) => b.type === "game")
    : undefined;
  const game =
    screen.kind === "version" && original?.versions?.[screen.index]
      ? historicalGame(original, screen.index)
      : original;
  const location = entryPath(site, entry);
  const sidebarSide =
    postKind === "blog" && !options.blogSidebar
      ? "none"
      : options.singleSidebar;
  const sidebar =
    sidebarSide === "none"
      ? null
      : sidebarContent({
          site,
          entries,
          navigate,
          postKind,
          tagsOverride: sidebarTags,
        });
  const sections = appSectionsForView(options, screen.kind);
  const side = sidebar ? sidebarSide : "none";
  const layout = postKind === "app"
    ? `ap-directory-layout ap-sidebar-${side}`
    : `appfire-story-layout sidebar-${side}`;
  function previewChange(next: ArticleView) {
    setPreviewView(next);
    root.current?.scrollIntoView({ block: "start" });
  }
  const Main = compact ? "div" : "main";
  return (
    <SiteFrame
      site={site}
      entries={entries}
      searchEntries={searchEntries}
      searchTarget={searchTarget}
      pages={entries.filter(
        (e) => e.type === "page" && e.status === "published",
      )}
      compact={compact}
      hasHero={options.singleSubheader}
      navigate={navigate}
    >
      {options.singleSubheader && (
        <DirectoryHero
          secondary
          site={site}
          entries={searchEntries}
          searchTarget={searchTarget}
          navigate={navigate}
        />
      )}
      <AdBanner site={site} placement="header" />
      <Main
        className={`ap-shell-width appfire-detail-wrap ${layout}`}
        ref={root}
      >
        <div className="appfire-article-main">
          {game ? (
            <>
              {screen.kind === "download" && (
                <a
                  className="appfire-return"
                  href={location}
                  onClick={(ev) => {
                    if (compact) {
                      ev.preventDefault();
                      previewChange({ kind: "entry" });
                    }
                  }}
                >
                  <ArrowLeft size={14} />
                  Back to {original?.text || entry.title}
                </a>
              )}
              <AppIntro
                site={site}
                entry={entry}
                game={game}
                options={options}
                navigate={navigate}
                canonical={canonical}
                allowVoting={screen.kind === "entry"}
                parentEntry={screen.kind === "version"}
                action={
                  <>
                    {screen.kind !== "download" && (
                      <a
                        className="appfire-download-button"
                        href="#app-download-links"
                        onClick={
                          compact
                            ? (event) => {
                                if (
                                  event.metaKey ||
                                  event.ctrlKey ||
                                  event.shiftKey ||
                                  event.altKey
                                )
                                  return;
                                event.preventDefault();
                                const section =
                                  root.current?.querySelector<HTMLElement>(
                                    "#app-download-links",
                                  );
                                section?.focus({ preventScroll: true });
                                section?.scrollIntoView({
                                  block: "start",
                                  behavior: window.matchMedia(
                                    "(prefers-reduced-motion: reduce)",
                                  ).matches
                                    ? "instant"
                                    : "smooth",
                                });
                              }
                            : undefined
                        }
                      >
                        <span className="appfire-cta-icon">
                          <ThemeIcon name="download" />
                        </span>
                        Download
                      </a>
                    )}
                    {screen.kind === "version" && (
                      <a
                        className="appfire-download-button appfire-latest-button"
                        href={location}
                        onClick={
                          compact
                            ? (event) => {
                                event.preventDefault();
                                previewChange({ kind: "entry" });
                              }
                            : undefined
                        }
                      >
                        <span className="appfire-cta-icon">
                          <ThemeIcon name="arrows-rotate" />
                        </span>
                        Latest version
                      </a>
                    )}
                  </>
                }
              />
              <AdBanner site={site} placement="single" />
              <AppSections
                key={
                  screen.kind + (screen.kind === "version" ? screen.index : "")
                }
                site={site}
                entry={entry}
                game={game}
                options={options}
                entries={entries}
                navigate={navigate}
                view={screen.kind}
                startWebsiteCountdown={
                  screen.kind === "download"
                    ? screen.startWebsiteCountdown
                    : undefined
                }
                sections={sections}
                openVersion={
                  compact
                    ? (index) => previewChange({ kind: "version", index })
                    : undefined
                }
              />
            </>
          ) : (
            <EditorialStory
              site={site}
              entry={entry}
              navigate={navigate}
              canonical={canonical}
            />
          )}
          {screen.kind === "entry" &&
            entry.type === "post" &&
            options.comments === "native" && (
              <CommentSection site={site} entry={entry} preview={compact} />
            )}
        </div>
        {sidebar}
      </Main>
    </SiteFrame>
  );
}
