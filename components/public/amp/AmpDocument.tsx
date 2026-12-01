/** @jsxImportSource preact */
import { h } from "preact";
import type { AppSection, ContentBox } from "@/lib/types";
import {
  appSectionsForView,
  customBoxesAt,
  themeForEntry,
} from "@/lib/entry-display";
import { render } from "preact-render-to-string";
import type { AppfireOptions, Entry, Site } from "@/lib/types";
import { entryKind, getAppfireOptions } from "@/lib/theme-defaults";
import {
  defaultThemeLabels,
  themeSectionEnabled,
  themeSectionNames,
} from "@/lib/theme-sections";
import { themeFontFamily } from "@/lib/theme-font";
import { themeContainerCss, themeContentWidth, themePageGutter } from "@/lib/theme-layout";
import { neonConfigured } from "@/lib/server-config";
import { canonicalFor, entryShareText, publicUrl, schemaGraph } from "../PublicMetadata";
import { withCategory } from "@/lib/categories";
import { entryPath, sitePath, type EntrySummary } from "../paths";
import {
  downloadContentBlocks,
  gameWebsiteDestination,
  secureUrl,
  versionPath,
  relatedEntries,
  websiteButtonSettings,
  websiteCountdownPath,
} from "../app-detail/app-links";
import { AmpBlocks, AmpImage } from "./AmpBlocks";
import { AmpFooter } from "./AmpFooter";

const standardBoilerplate =
  "body{-webkit-animation:-amp-start 8s steps(1,end) 0s 1 normal both;-moz-animation:-amp-start 8s steps(1,end) 0s 1 normal both;-ms-animation:-amp-start 8s steps(1,end) 0s 1 normal both;animation:-amp-start 8s steps(1,end) 0s 1 normal both}@-webkit-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-moz-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-ms-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@-o-keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}@keyframes -amp-start{from{visibility:hidden}to{visibility:visible}}";
const noScriptBoilerplate =
  "body{-webkit-animation:none;-moz-animation:none;-ms-animation:none;animation:none}";
const searchCss = `
.reader-header{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.reader-header>a{overflow-wrap:anywhere}
.reader-footer .footer-widgets{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:1.25rem}
.reader-footer h2,.reader-footer p,.reader-footer ul{margin:0 0 .5rem}
.reader-footer p{white-space:pre-line}
.reader-footer nav{display:flex;flex-wrap:wrap;gap:.5rem 1rem}
.search-row{padding:16px var(--reader-inset) 0}
.reader-search{display:flex;width:100%;margin:0}
.reader-search input,.reader-search button{box-sizing:border-box;height:44px;border:0;font:inherit}
.reader-search input{flex:1;min-width:0;padding:0 14px;border-radius:var(--download-radius) 0 0 var(--download-radius);background:#f2f2f2;color:#343941}
.reader-search button{display:grid;place-items:center;width:48px;border-radius:0 var(--download-radius) var(--download-radius) 0;background:var(--accent);color:#fff;cursor:pointer}
.reader-search :focus-visible{outline:2px solid currentColor;outline-offset:-3px}
`;
const websiteButtonCss = `
.website-download{display:flex}
.website-download.center{justify-content:center}
.website-download.column{flex-direction:column}
.website-button{
  position:relative;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;
  min-height:35px;max-width:100%;padding:7px 24px;padding-inline-start:56px;
  border-radius:var(--download-radius);overflow:hidden;background:var(--download-color);color:#fff;
  font:600 14px/20px var(--body-font);text-align:center;text-decoration:none;overflow-wrap:anywhere
}
.website-button-icon{
  position:absolute;inset-block:0;inset-inline-start:0;width:33px;
  display:grid;place-items:center;background:rgba(0,0,0,.067)
}
.website-button:hover{filter:brightness(1.12)}
.website-button:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
`;
const css =
  "body{display:flex;flex-direction:column;min-height:100vh;min-height:100dvh}main{flex-grow:1}" +
  "body{margin:0;overflow-wrap:anywhere;font:16px/1.6 system-ui,sans-serif;color:var(--ink);background:var(--paper)}header,footer{background:#202630;color:#fff}header a,footer a{color:inherit}header,footer,main{padding:20px var(--reader-inset)}main{background:var(--paper)}a{color:var(--accent)}h1,h2,h3{line-height:1.25;letter-spacing:-.025em}h1{font-size:2.1rem}h2{font-size:1.45rem}dt{font-weight:650}dd{margin-left:0}figure{margin:16px 0}amp-img img{object-fit:contain}figcaption,small{font-size:.875rem}blockquote{border-left:3px solid #1bbc9b;margin:10px 0;padding:0 14px}.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:12px}.card{margin:18px 0;border-top:1px solid #dae0e3;padding-top:10px}.badge{display:inline-block;background:#12715b;color:white;padding:7px 15px;border-radius:5px;text-decoration:none}" +
  "@media(prefers-reduced-motion:no-preference){html:has(#app-download-links){scroll-behavior:smooth}}" +
  searchCss + websiteButtonCss;

const ampFonts: Record<string, string> = {
  "Open Sans": "/fonts/open-sans.woff2",
  Rubik: "/fonts/rubik.woff2",
  "DM Sans": "/fonts/dm-sans.woff2",
};

function ampFontFace(name: string) {
  if (!Object.hasOwn(ampFonts, name)) return "";
  return `@font-face{font-family:'${name} Variable';font-style:normal;font-weight:600;font-display:swap;src:url('${ampFonts[name]}') format('woff2')}`;
}
const infoNames = {
  publisher: "Developer",
  version: "Version",
  android: "Android requirement",
  size: "File size",
  releaseDate: "Release date",
  updatedDate: "Last updated",
  installs: "Installs",
  price: "Price",
};
interface Props {
  site: Site;
  entry: Entry;
  entries: EntrySummary[];
}

function AmpSearch({ site, slug, label }: { site: Site; slug: string; label: string }) {
  return (
    <form
      className="reader-search"
      action={sitePath(site)}
      method="get"
      target="_top"
      role="search"
    >
      <input type="hidden" name="from" value={slug} />
      <input type="hidden" name="view" value="amp" />
      <input
        type="search"
        name="q"
        aria-label={label}
        placeholder={label}
        maxLength={300}
      />
      <button
        type="submit"
        aria-label={label === defaultThemeLabels.search ? themeSectionNames.search : label}
      >
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
        >
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="m16 16 5 5" />
        </svg>
      </button>
    </form>
  );
}

function WebsiteButton({
  label,
  href,
  layout,
}: {
  label: string;
  href: string;
  layout: AppfireOptions["downloadStyle"];
}) {
  return (
    <p className={`website-download ${layout}`}>
      <a
        className="website-button"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title="Opens in a new tab"
      >
        <span className="website-button-icon" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
          </svg>
        </span>
        {label}
      </a>
    </p>
  );
}

function Banner({ slot }: { slot: AppfireOptions["ads"]["single"] }) {
  if (!slot.mobile && !slot.desktop) return null;
  const alt = slot.alt || "Advertisement";
  const alternate = slot.mobile && slot.mobile !== slot.desktop;
  const asset = (
    <>
      {slot.desktop && (
        <AmpImage
          src={slot.desktop}
          alt={alt}
          media={alternate ? "not all and (max-width: 640px)" : undefined}
        />
      )}
      {alternate && <AmpImage src={slot.mobile} alt={alt} media="(max-width: 640px)" />}
    </>
  );
  const link = secureUrl(slot.url);
  return (
    <aside aria-label="Advertisement">
      {link ? (
        <a href={link} rel="sponsored">
          {asset}
        </a>
      ) : (
        asset
      )}
    </aside>
  );
}
function CustomAt({
  site,
  entry,
  after,
}: {
  site: Site;
  entry: Entry;
  after: ContentBox["after"];
}) {
  return (
    <>
      {customBoxesAt(site, entry, after, "entry").map((box) => (
        <section className="card">
          <h2>{box.title}</h2>
          <AmpBlocks blocks={box.blocks} />
        </section>
      ))}
    </>
  );
}

function AppArticle({ site, entry, entries }: Props) {
  const options = getAppfireOptions(site.theme);
  const game = entry.blocks.find((block) => block.type === "game");
  if (!game || entry.type !== "post" || entryKind(entry) !== "app")
    return (
      <>
        <AmpBlocks blocks={entry.blocks} />
        <CustomAt site={site} entry={entry} after="description" />
      </>
    );
  const website = gameWebsiteDestination(game, site);
  const button = websiteButtonSettings(game, options);
  const websiteHref = website && (button.downloadDelay || button.redirectDelay)
    ? websiteCountdownPath(site, entry)
    : website;
  const directReleaseHref = options.directVersionLinks ? websiteHref : undefined;
  const related = relatedEntries(entry, entries, options);
  const facts = options.infoFields.filter((key) => game[key]);
  const renderSection = (section: AppSection) => {
    switch (section) {
      case "description":
        return (
          <AmpBlocks blocks={entry.blocks.filter((b) => b.type !== "game")} />
        );
      case "news":
        return game.news ? (
          <section className="card">
            <h2>What's new</h2>
            <p>{game.news}</p>
          </section>
        ) : null;
      case "screenshots":
        return game.screenshots?.length ? (
          <section className="card">
            <h2>Screenshots</h2>
            {game.screenshots.map((shot) => (
              <AmpImage src={shot.url} alt={shot.alt} />
            ))}
          </section>
        ) : null;
      case "video":
        return secureUrl(game.videoUrl) ? (
          <p>
            <a href={secureUrl(game.videoUrl)}>Watch video</a>
          </p>
        ) : null;
      case "downloads": {
        const content = downloadContentBlocks(game, options.installHelp);
        return (
          <section id="app-download-links" className="card">
            <h2>Download links</h2>
            {websiteHref && (
              <WebsiteButton
                label={button.label}
                layout={options.downloadStyle}
                href={websiteHref}
              />
            )}
            {!website && !content.length && (
              <p>No game website is available yet.</p>
            )}
            <AmpBlocks blocks={content} />
          </section>
        );
      }
      case "versions":
        return game.versions?.length ? (
          <section className="card">
            <h2>{options.labels.versions}</h2>
            <ul>
              {game.versions
                .slice(0, options.versionLimit)
                .map((version, index) => (
                  <li>
                    <a
                      href={directReleaseHref ?? versionPath(site, entry, index)}
                      target={directReleaseHref ? "_blank" : undefined}
                      rel={directReleaseHref ? "noopener noreferrer" : undefined}
                      title={directReleaseHref ? "Opens in a new tab" : undefined}
                    >
                      {version.version}
                    </a>{" "}
                    {version.date}
                  </li>
                ))}
            </ul>
          </section>
        ) : null;
      case "related":
        return related.length ? (
          <section className="card">
            <h2>{options.labels.related}</h2>
            <ul>
              {related.map((item) => (
                <li>
                  <a href={entryPath(site, item)}>{item.title}</a>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
    }
  };
  return (
    <>
      <p>
        <a className="badge" href="#app-download-links">
          Download
        </a>
      </p>
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map((key) => (
            <div>
              <dt>{infoNames[key]}</dt>
              <dd>{game[key]}</dd>
            </div>
          ))}
        </dl>
      )}
      {appSectionsForView(options, "entry").map((section) => (
        <>
          {renderSection(section)}
          <CustomAt site={site} entry={entry} after={section} />
        </>
      ))}
    </>
  );
}

function AmpDocument({ site, entry: raw, entries: stored }: Props) {
  const entry = withCategory(site.theme.appfire, raw);
  const entries = stored.map((item) => withCategory(site.theme.appfire, item));
  const options = getAppfireOptions(site.theme);
  const canonical = canonicalFor(site, entry);
  const share = entryShareText(site, entry);
  const shareImage = entry.coverImage || options.covers[0];
  const isApp = entry.type === "post" && entryKind(entry) === "app";
  const search = !isApp && themeSectionEnabled(options, "search") && (
    <AmpSearch site={site} slug={entry.slug} label={options.labels.search || defaultThemeLabels.search} />
  );
  const hex = (value: string, fallback: string) =>
    /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value) ? value : fallback;
  const light = "--paper:#fff;--ink:#252d38";
  const dark =
    "--paper:" +
    hex(site.theme.background, "#1d222d") +
    ";--ink:" +
    hex(site.theme.foreground, "#d8d2d2");
  const containerCss = themeContainerCss(options.width, "amp");
  const readerInset = isApp || containerCss
    ? `max(${themePageGutter}, calc((100% - var(--arc-content-width)) / 2 + ${themePageGutter}))`
    : "max(18px,calc((100% - 720px)/2))";
  const palette =
    `:root{--arc-content-width:${themeContentWidth(options.width)};--reader-inset:${readerInset};--accent:` +
    hex(site.theme.accent, "#1bbc9b") +
    ";--body-font:" +
    themeFontFamily(site.theme.bodyFont) +
    ";--download-color:" +
    hex(options.downloadColor, "#0f856d") +
    ";--download-radius:" +
    (options.rounded ? (options.referenceCatalog ? "20px" : "18px") : "0px") +
    ";" +
    (options.colorMode === "dark" ? dark : light) +
    "}" +
    (options.colorMode === "system"
      ? "@media(prefers-color-scheme:dark){:root{" + dark + "}}"
      : "");
  const trackingId =
    neonConfigured() && /^G-[A-Z0-9]{1,14}$/.test(options.googleAnalyticsId)
      ? options.googleAnalyticsId
      : "";
  const graph = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": schemaGraph(site, entries, entry),
  }).replace(/</g, "\\u003c");
  return (
    <html {...{ amp: "" }} lang="en">
      <head>
        <meta charSet="utf-8" />
        <script async src="https://cdn.ampproject.org/v0.js"></script>
        {search &&
          h("script", {
            async: true,
            "custom-element": "amp-form",
            src: "https://cdn.ampproject.org/v0/amp-form-0.1.js",
          })}
        {trackingId &&
          h("script", {
            async: true,
            "custom-element": "amp-analytics",
            src: "https://cdn.ampproject.org/v0/amp-analytics-0.1.js",
          })}
        <title>{entry.seo.title || entry.title}</title>
        <link rel="canonical" href={canonical} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content={entry.type === "post" ? "article" : "website"} />
        <meta property="og:site_name" content={site.name} />
        <meta property="og:title" content={share.title} />
        <meta property="og:description" content={share.description} />
        <meta name="twitter:card" content={shareImage ? "summary_large_image" : "summary"} />
        <meta name="twitter:title" content={share.title} />
        <meta name="twitter:description" content={share.description} />
        {shareImage && <meta property="og:image" content={publicUrl(site, shareImage)} />}
        {shareImage && <meta name="twitter:image" content={publicUrl(site, shareImage)} />}
        {options.favicon && <link rel="icon" href={options.favicon} />}
        <meta
          name="viewport"
          content="width=device-width,minimum-scale=1,initial-scale=1"
        />
        <meta
          name="description"
          content={entry.seo.description || entry.excerpt || site.description}
        />
        {entry.seo.noindex && <meta name="robots" content="noindex,follow" />}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: graph }}
        />
        {h("style", { "amp-boilerplate": "" }, standardBoilerplate)}
        <noscript>
          {h("style", { "amp-boilerplate": "" }, noScriptBoilerplate)}
        </noscript>
        {h("style", { "amp-custom": "" }, ampFontFace(site.theme.bodyFont) + palette + containerCss + css)}
      </head>
      <body>
        {trackingId &&
          h(
            "amp-analytics",
            { type: "gtag", "data-credentials": "include" },
            <script
              type="application/json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  vars: {
                    gtag_id: trackingId,
                    config: { [trackingId]: { groups: "default" } },
                  },
                }),
              }}
            />,
          )}
        <header className="reader-header">
          <a href={sitePath(site)}>{site.name}</a>
          {options.headerSearch && search}
        </header>
        {!options.headerSearch && search && (
          <div className="search-row">{search}</div>
        )}
        <main>
          <article>
            <small>{entry.category}</small>
            <h1>{entry.title}</h1>
            {entry.coverImage && (
              <AmpImage src={entry.coverImage} alt="" square />
            )}
            {entry.excerpt && <p>{entry.excerpt}</p>}
            <p>
              <small>
                {entry.author}
                {entry.author ? " · " : ""}
                <time dateTime={entry.updatedAt}>
                  {entry.updatedAt.slice(0, 10)}
                </time>
              </small>
            </p>
            <Banner slot={options.ads.single} />
            <CustomAt site={site} entry={entry} after="top" />
            <AppArticle site={site} entry={entry} entries={entries} />
            <Banner slot={options.ads.singleMiddle} />
            <CustomAt site={site} entry={entry} after="bottom" />
            <p>
              <a href={entryPath(site, entry)}>Open full page</a>
            </p>
          </article>
        </main>
        <AmpFooter site={site} options={options} entries={entries} />
      </body>
    </html>
  );
}

export function renderAmpDocument(props: Props) {
  return (
    "<!doctype html>" +
    render(
      <AmpDocument {...props} site={themeForEntry(props.site, props.entry)} />,
    )
  );
}
