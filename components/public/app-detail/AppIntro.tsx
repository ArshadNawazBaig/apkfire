"use client";
import { ExternalLink, Gamepad2 } from "lucide-react";
import type { ReactNode } from "react";
import { gamePageAddress } from "@/lib/game-website";
import type {
  AppInfoField,
  AppfireOptions,
  Block,
  Entry,
  Site,
} from "@/lib/types";
import { ContentLink, DirectoryLink, type LocalNavigation } from "../SiteFrame";
import { appDate, secureUrl } from "./app-links";
import { AppRating } from "./AppRating";
import { ReportApp } from "./ReaderFeedback";
import { ThemeIcon } from "../ThemeIcon";
import { ReaderImage } from "../ReaderImage";
import { entryPath } from "../paths";

function StoreLink({ url }: { url: string }) {
  const label =
    new URL(url).hostname === "play.google.com"
      ? "Google Play"
      : "Publisher website";
  return (
    <a
      className="appfire-store"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label === "Google Play" ? (
        <img
          src="/artwork/google-play.webp"
          width={120}
          height={24}
          alt="Google Play"
        />
      ) : (
        <>
          <ExternalLink size={15} aria-hidden />
          {label}
        </>
      )}
    </a>
  );
}
export function AppBreadcrumb({
  site,
  entry,
  navigate,
  parentEntry,
}: {
  parentEntry?: boolean;
  site: Site;
  entry: Entry;
  navigate?: LocalNavigation;
}) {
  return (
    <nav className="appfire-crumbs" aria-label="Breadcrumb">
      <ContentLink site={site} navigate={navigate}>
        Home
      </ContentLink>
      {entry.category && (
        <>
          <span>/</span>
          <DirectoryLink
            site={site}
            target={{ category: entry.category }}
            navigate={navigate}
          >
            {entry.category}
          </DirectoryLink>
        </>
      )}
      {parentEntry && (
        <>
          <span>/</span>
          <ContentLink site={site} entry={entry} navigate={navigate}>
            {entry.blocks.find((b) => b.type === "game")?.text || entry.title}
          </ContentLink>
        </>
      )}
    </nav>
  );
}
const infoNames: Record<AppInfoField, string> = {
  publisher: "Developer",
  version: "Version",
  android: "Requirements",
  size: "Size",
  releaseDate: "Released on",
  updatedDate: "Updated",
  installs: "Downloads",
  price: "Price",
};
function AppInformation({
  game,
  options,
  site,
  navigate,
}: {
  site: Site;
  navigate?: LocalNavigation;
  game: Block;
  options: AppfireOptions;
}) {
  const store = gamePageAddress(game.storeUrl);
  const rows = options.infoFields.flatMap((key) => {
    const text = game[key];
    if (!text?.trim()) return [];
    return [
      {
        key,
        label: infoNames[key],
        text:
          key === "releaseDate" || key === "updatedDate" ? appDate(text) : text,
      },
    ];
  });
  if (!rows.length && !store) return null;
  return (
    <dl className="appfire-info">
      {rows.map(({ key, label, text }) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>
            {key === "publisher" ? (
              <DirectoryLink
                site={site}
                navigate={navigate}
                target={{ developer: text }}
              >
                {text}
              </DirectoryLink>
            ) : (
              text
            )}
          </dd>
        </div>
      ))}
      {store && (
        <div>
          <dt>Get it on</dt>
          <dd>
            <StoreLink url={store} />
          </dd>
        </div>
      )}
    </dl>
  );
}
export function SocialShare({
  site,
  entry,
  canonical,
  colors,
}: {
  site: Site;
  entry: Entry;
  canonical?: string;
  colors: string;
}) {
  const page = encodeURIComponent(canonical || entry.seo.canonical || "");
  const title = encodeURIComponent(entry.title);
  const shares = [
    {
      name: "Facebook",
      mark: "brand:facebook-f",
      url: (u: string) => "https://www.facebook.com/sharer/sharer.php?u=" + u,
    },
    {
      name: "Twitter",
      mark: "brand:x-twitter",
      url: (u: string) =>
        "https://twitter.com/intent/tweet?text=" + title + "&url=" + u,
    },
    {
      name: "Pinterest",
      mark: "brand:pinterest",
      url: (u: string) =>
        "https://www.pinterest.com/pin/create/button/?url=" +
        u +
        "&description=" +
        title,
    },
    {
      name: "Telegram",
      mark: "brand:telegram",
      url: (u: string) => "https://t.me/share/url?url=" + u + "&text=" + title,
    },
    {
      name: "Whatsapp",
      mark: "brand:whatsapp",
      url: (u: string) => "https://wa.me/?text=" + title + "%20" + u,
    },
  ];
  return (
    <nav
      aria-label={
        entry.postKind === "app" ? "Share this app" : "Share this page"
      }
      className={"appfire-share " + (colors === "brand" ? "brand-colors" : "")}
    >
      {shares.map((s) => (
        <a
          key={s.name}
          aria-label={s.name}
          data-network={s.name}
          href={s.url(page)}
          onClick={(event) => {
            if (!page) {
              event.currentTarget.href = s.url(
                encodeURIComponent(
                  new URL(entryPath(site, entry), window.location.origin).href,
                ),
              );
            }
          }}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ThemeIcon name={s.mark} />
          <span>{s.name}</span>
        </a>
      ))}
    </nav>
  );
}
export function AppIntro({
  site,
  entry,
  game,
  options,
  navigate,
  canonical,
  action,
  allowVoting = true,
  parentEntry,
}: {
  allowVoting?: boolean;
  parentEntry?: boolean;
  site: Site;
  entry: Entry;
  game: Block;
  options: AppfireOptions;
  navigate?: LocalNavigation;
  canonical?: string;
  action?: ReactNode;
}) {
  const youtube = options.showYoutube && secureUrl(options.social.youtube);
  return (
    <header className="appfire-app-intro">
      <div className="appfire-cover-column">
        {entry.coverImage ? (
          <ReaderImage
            variant="icon"
            sizes="(max-width: 395px) 45vw, (max-width: 600px) 172px, 150px"
            width={150}
            height={150}
            className="appfire-app-icon"
            src={entry.coverImage}
            alt={game.text || entry.title}
            fetchPriority="high"
          />
        ) : (
          <span className="appfire-app-icon empty">
            <Gamepad2 size={48} />
          </span>
        )}
        {action}
        {youtube && (
          <a
            className="appfire-social-cta youtube"
            href={youtube}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="appfire-cta-icon">
              <ThemeIcon name="brand:youtube" />
            </span>
            YouTube
          </a>
        )}
        {options.showStars && (
          <AppRating
            game={game}
            siteId={site.id}
            entryId={entry.id}
            interactive={allowVoting && !navigate}
          />
        )}
        {options.reports && (
          <ReportApp
            site={site}
            entry={entry}
            preview={!!navigate}
            askEmail={options.reportEmail}
          />
        )}
      </div>
      <div className="appfire-identity">
        <AppBreadcrumb
          site={site}
          entry={entry}
          navigate={navigate}
          parentEntry={parentEntry}
        />
        <h1>
          {game.text || entry.title}{" "}
          {game.version && <small>{game.version}</small>}
        </h1>
        <div className="appfire-ident-badges">
          {entry.category && (
            <DirectoryLink
              site={site}
              target={{ category: entry.category }}
              navigate={navigate}
            >
              {entry.category}
            </DirectoryLink>
          )}
          {game.mod && <span>MOD</span>}
        </div>
        {options.shortDescription && entry.excerpt && (
          <p className="appfire-short">{entry.excerpt}</p>
        )}
        <AppInformation
          game={game}
          options={options}
          site={site}
          navigate={navigate}
        />
        {options.showShare && (
          <SocialShare
            site={site}
            entry={entry}
            canonical={canonical}
            colors={options.shareColors}
          />
        )}
      </div>
    </header>
  );
}
