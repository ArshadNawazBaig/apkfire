"use client";
import type { AppfireOptions, Block, Entry, Site } from "@/lib/types";
import { ArticleBlocks } from "../ArticleBlocks";
import { ArticleBox } from "./ArticleBox";
import { WebsiteDownload } from "./WebsiteDownload";
import {
  downloadContentBlocks,
  gameWebsiteDestination,
  websiteButtonSettings,
  websiteCountdownPath,
  type WebsiteCountdownStart,
} from "./app-links";

export function DownloadSection({
  site,
  entry,
  game,
  options,
  preview,
  startWebsiteCountdown,
}: {
  site: Site;
  entry: Entry;
  game: Block;
  options: AppfireOptions;
  preview: boolean;
  startWebsiteCountdown?: WebsiteCountdownStart;
}) {
  const website = gameWebsiteDestination(game, site);
  const { label, downloadDelay, redirectDelay } = websiteButtonSettings(
    game,
    options,
  );
  const availabilityDelay =
    startWebsiteCountdown === "redirect" ? 0 : downloadDelay;
  const content = downloadContentBlocks(game, options.installHelp);
  return (
    <ArticleBox id="app-download-links" title="Download links">
      {website && (
        <WebsiteDownload
          key={JSON.stringify([
            website,
            availabilityDelay,
            redirectDelay,
            startWebsiteCountdown,
          ])}
          label={label}
          downloadDelay={availabilityDelay}
          redirectDelay={redirectDelay}
          layout={options.downloadStyle}
          destination={website}
          countdownPage={websiteCountdownPath(site, entry)}
          redirectPage={websiteCountdownPath(site, entry, true)}
          startImmediately={Boolean(startWebsiteCountdown)}
          preview={preview}
          ring={options.timerStyle === "ring"}
        />
      )}
      {!website && !content.length && (
        <p>A game website hasn’t been added yet.</p>
      )}
      {content.length > 0 && (
        <div className="appfire-download-content">
          <ArticleBlocks blocks={content} />
        </div>
      )}
    </ArticleBox>
  );
}
