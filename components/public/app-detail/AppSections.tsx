"use client";
import { useId, useState } from "react";
import { ChevronDown, Gamepad2 } from "lucide-react";
import type { AppfireOptions, AppSection, Block, Entry, Site } from "@/lib/types";
import { ArticleBox, CustomArticleBoxes } from "./ArticleBox";
import { ArticleBlocks } from "../ArticleBlocks";
import { ContentLink, type LocalNavigation } from "../SiteFrame";
import type { EntrySummary } from "../paths";
import {
  secureUrl,
  gameWebsiteDestination,
  websiteButtonSettings,
  websiteCountdownPath,
  versionPath,
  relatedEntries,
  type WebsiteCountdownStart,
} from "./app-links";
import { AdBanner } from "../DirectoryWidgets";
import { DownloadSection } from "./DownloadSection";
import { AppVideo, ScreenshotGallery } from "./MediaSections";

function Description({
  entry,
  game,
  options,
}: {
  entry: Entry;
  game: Block;
  options: AppfireOptions;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const blocks = entry.blocks.filter((b) => b.id !== game.id);
  const long =
    blocks
      .map((b) => [b.text, b.answer, ...(b.items || [])].join(" "))
      .join(" ").length > 480;
  const clipped = long && options.readMore && !expanded;
  return (
    <>
      <div
        id={id}
        className={clipped ? "appfire-description clipped" : "appfire-description"}
      >
        {game.text && entry.title !== game.text && <h3>{entry.title}</h3>}
        <ArticleBlocks blocks={blocks} />
      </div>
      {long && options.readMore && (
        <button
          className="appfire-read-more"
          aria-expanded={!clipped}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Read less" : "Read more"}
          <ChevronDown
            size={14}
            style={expanded ? { transform: "rotate(180deg)" } : undefined}
          />
        </button>
      )}
    </>
  );
}
export function AppSections({
  site,
  entry,
  game,
  options,
  entries,
  navigate,
  sections,
  view,
  startWebsiteCountdown,
  openVersion,
}: {
  site: Site;
  entry: Entry;
  game: Block;
  options: AppfireOptions;
  entries: EntrySummary[];
  navigate?: LocalNavigation;
  sections: AppSection[];
  view: "entry" | "download" | "version";
  startWebsiteCountdown?: WebsiteCountdownStart;
  openVersion?: (i: number) => void;
}) {
  const versions = game.versions?.slice(0, options.versionLimit) || [];
  const gameSite = options.directVersionLinks && gameWebsiteDestination(game, site);
  const { downloadDelay, redirectDelay } = websiteButtonSettings(game, options);
  const releaseLink = gameSite && (downloadDelay || redirectDelay
    ? websiteCountdownPath(site, entry)
    : gameSite);
  const showSize = versions.some((v) => v.size);
  const showAndroid = versions.some((v) => v.android);
  const related = relatedEntries(entry, entries, options);
  function section(kind: AppSection) {
    switch (kind) {
      case "description":
        return (
          (options.referenceCatalog ||
            entry.blocks.some((b) => b.id !== game.id)) && (
            <ArticleBox title="Description">
              <Description entry={entry} game={game} options={options} />
            </ArticleBox>
          )
        );
      case "news":
        return (
          game.news && (
            <ArticleBox title="What's new">
              <p className="appfire-multiline">{game.news}</p>
            </ArticleBox>
          )
        );
      case "downloads":
        return (
          <DownloadSection
            site={site}
            entry={entry}
            game={game}
            options={options}
            startWebsiteCountdown={startWebsiteCountdown}
            preview={!!navigate}
          />
        );
      case "screenshots":
        return (
          !!game.screenshots?.length && (
            <ArticleBox title="Images">
              <ScreenshotGallery
                images={game.screenshots}
                lazy={options.lazyImages}
              />
            </ArticleBox>
          )
        );
      case "video":
        return (
          secureUrl(game.videoUrl) && (
            <ArticleBox title="Video">
              <AppVideo url={game.videoUrl!} />
            </ArticleBox>
          )
        );
      case "versions":
        return (
          versions.length > 0 && (
            <ArticleBox title={options.labels.versions}>
              <table className="appfire-versions">
                <thead>
                  <tr>
                    <th>Version</th>
                    {showSize && <th>Size</th>}
                    {showAndroid && <th>Requirements</th>}
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v, i) => {
                    return (
                      <tr key={i}>
                        <td>
                          <a
                            href={releaseLink || versionPath(site, entry, i)}
                            target={releaseLink ? "_blank" : undefined}
                            rel={releaseLink ? "noopener noreferrer" : undefined}
                            onClick={(ev) => {
                              if (openVersion) {
                                ev.preventDefault();
                                if (!releaseLink) openVersion(i);
                              }
                            }}
                          >
                            {v.version}
                          </a>
                        </td>
                        {showSize && <td>{v.size || "—"}</td>}
                        {showAndroid && <td>{v.android || "—"}</td>}
                        <td>
                          {v.date ? v.date.split("-").reverse().join("/") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ArticleBox>
          )
        );
      case "related":
        return (
          !!related.length && (
            <ArticleBox title={options.labels.related}>
              <div className="appfire-related-grid">
                {related.map((item) => (
                  <ContentLink
                    site={site}
                    entry={item}
                    navigate={navigate}
                    key={item.id}
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt=""
                        loading={options.lazyImages ? "lazy" : "eager"}
                      />
                    ) : (
                      <Gamepad2 size={34} />
                    )}
                    <span>
                      <strong>{item.game?.text || item.title}</strong>
                      <small>{item.game?.version || item.category}</small>
                    </span>
                  </ContentLink>
                ))}
              </div>
            </ArticleBox>
          )
        );
    }
  }
  const rendered = sections
    .map((kind) => ({ kind, body: section(kind) }))
    .filter((item) => item.body);
  const middleAfter =
    rendered.find(({ kind }) => kind === "news")?.kind ?? rendered[0]?.kind;
  const shared = {
    site,
    entry,
    view,
    shownSections: rendered.map((item) => item.kind),
  };
  return (
    <>
      <CustomArticleBoxes {...shared} after="top" />
      {rendered.map(({ kind, body }) => (
        <div key={kind} className="appfire-section-wrap">
          {body}
          <CustomArticleBoxes {...shared} after={kind} />
          {kind === middleAfter && view === "entry" && (
            <AdBanner site={site} placement="singleMiddle" />
          )}
        </div>
      ))}
      <CustomArticleBoxes {...shared} after="bottom" />
    </>
  );
}
