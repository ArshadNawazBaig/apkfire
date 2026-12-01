"use client";
import type { WorkspaceChange } from "@/lib/workspace-changes";

import { useState } from "react";
import "@/styles/theme-options.css";
import { GridColumns } from "./GridColumns";
import { SiteCategories } from "./SiteCategories";
import { PostSidebarEditor } from "./PostSidebarEditor";
import { FooterEditor } from "./FooterEditor";
import { DirectoryShareEditor } from "./DirectoryShareEditor";
import { ThemeSectionsEditor } from "./ThemeSectionsEditor";
import { Plus } from "lucide-react";
import { CaptchaOption } from "./CaptchaOption";
import { PublishingGroups } from "./publishing/PublishingGroups";
import { FeedbackInbox } from "./FeedbackInbox";
import { CustomBoxes } from "@/components/content/CustomBoxes";
import { MenuEditor } from "./MenuEditor";
import { MediaPicker } from "@/components/content/MediaPicker";
import type {
  AdPlacement,
  AppfireOptions,
  Entry,
  PostSidebarKind,
  Site,
  Theme,
} from "@/lib/types";
import { entryKind } from "@/lib/theme-defaults";
import { withDownloadSection } from "@/lib/entry-display";
import {
  AssetInput,
  CheckOption,
  Checklist,
  Choice,
  ColorInput,
  CountInput,
  OrderedChoices,
  Setting,
  TextInput,
  type ThemeMedia,
} from "./PanelFields";
import { boxes, fields, networks, type PanelSection } from "./panel-sections";

type Keys<T> = {
  [K in keyof AppfireOptions]-?: AppfireOptions[K] extends T ? K : never;
}[keyof AppfireOptions];
interface Props extends ThemeMedia {
  group: PanelSection;
  theme: Theme;
  options: AppfireOptions;
  site: Site;
  entries: Entry[];
  sidebarKind: PostSidebarKind;
  onSidebarKindChange: (kind: PostSidebarKind) => void;
  onWorkspaceChange: (change: WorkspaceChange) => void;
  onTheme: (patch: Partial<Theme>) => void;
  onOptions: (patch: Partial<AppfireOptions>) => void;
}
const sidebars = { none: "Hidden", left: "Left", right: "Right" } as const;
const fontList = [
  "Open Sans",
  "Rubik",
  "DM Sans",
  "System",
  "Arial",
  "Georgia",
  "Verdana",
  "Courier New",
];
const adNames: Record<AdPlacement, string> = {
  header: "Below the header",
  home: "Homepage feed",
  single: "App detail · above description",
  singleMiddle: "App detail · below release notes",
  sidebar: "Sidebar",
  footer: "Above the footer",
};
export function ThemeOptions({
  group,
  theme,
  options,
  site,
  entries,
  sidebarKind,
  onSidebarKindChange,
  onWorkspaceChange,
  onTheme,
  onOptions,
  media,
  onUpload,
}: Props) {
  const [placement, setPlacement] = useState<AdPlacement>("header");
  const [showInbox, setShowInbox] = useState(false);
  const library = { media, onUpload };
  const published = entries.filter(
    (item) => item.siteId === site.id && item.status === "published"
  );
  const apps = published.filter(
    (item) => item.type === "post" && entryKind(item) === "app"
  );
  function toggle(key: Keys<boolean>, label: string, help?: string) {
    return (
      <Setting label={label} help={help}>
        <CheckOption
          label={label}
          checked={options[key]}
          onChange={(value) => onOptions({ [key]: value })}
        />
      </Setting>
    );
  }
  function count(
    key: Keys<number>,
    label: string,
    min: number,
    max: number,
    help?: string
  ) {
    return (
      <Setting label={label} help={help}>
        <CountInput
          label={label}
          value={options[key]}
          min={min}
          max={max}
          onChange={(value) => onOptions({ [key]: value })}
        />
      </Setting>
    );
  }
  function choice<K extends Keys<string>>(
    key: K,
    label: string,
    labels: Record<AppfireOptions[K] & string, string>,
    help?: string
  ) {
    return (
      <Setting label={label} help={help}>
        <Choice
          label={label}
          value={options[key]}
          labels={labels}
          onChange={(value) => onOptions({ [key]: value })}
        />
      </Setting>
    );
  }
  function text(
    key: Keys<string>,
    label: string,
    multiline = false,
    help?: string
  ) {
    return (
      <Setting label={label} help={help}>
        <TextInput
          label={label}
          value={options[key]}
          multiline={multiline}
          onChange={(value) => onOptions({ [key]: value })}
        />
      </Setting>
    );
  }
  function color(key: Keys<string>, label: string) {
    return (
      <Setting label={label}>
        <ColorInput
          label={label}
          value={options[key]}
          onChange={(value) => onOptions({ [key]: value })}
        />
      </Setting>
    );
  }
  if (group === "feedback")
    return (
      <div className="ap-inbox">
        <FeedbackInbox siteId={site.id} entries={entries} />
      </div>
    );
  if (
    group === "importer" ||
    group === "mods" ||
    group === "servers" ||
    group === "shorteners" ||
    group === "updates"
  )
    return (
      <PublishingGroups
        key={group}
        group={group}
        site={site}
        entries={entries}
        media={media}
        settings={options.publishing}
        onWorkspaceChange={onWorkspaceChange}
        onChange={(publishing) => onOptions({ publishing })}
      />
    );
  if (group === "general")
    return (
      <>
        <Setting
          label="Logo"
          help="Choose a logo up to 60 px tall."
        >
          <AssetInput
            label="Logo"
            value={options.logo}
            onChange={(logo) => onOptions({ logo })}
            {...library}
          />
        </Setting>
        <Setting label="Favicon" help="The icon shown in browser tabs and on mobile devices.">
          <AssetInput
            label="Favicon"
            value={options.favicon}
            onChange={(favicon) => onOptions({ favicon })}
            {...library}
          />
          <p className="wp-asset-help">
            <a
              href="https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel#icon"
              target="_blank"
              rel="noreferrer"
            >
              Favicon guide
            </a>
          </p>
        </Setting>
        <Setting label="Social networks">
          <fieldset className="wp-social-color">
            <legend>Icon color</legend>
            <div>
              {(["gray", "brand"] as const).map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="socialColor"
                    value={value}
                    checked={options.shareColors === value}
                    onChange={() => onOptions({ shareColors: value })}
                  />
                  {value === "gray" ? "Gray (Default)" : "Color"}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="ap-subfields ap-social-fields">
            {(Object.keys(networks) as (keyof typeof networks)[]).map((key) => (
              <label key={key}>
                {networks[key]}
                <TextInput
                  label={networks[key] + " URL"}
                  type="url"
                  placeholder={
                    "https://" +
                    {
                      x: "twitter.com",
                      facebook: "facebook.com",
                      instagram: "instagram.com",
                      youtube: "youtube.com",
                      pinterest: "pinterest.com",
                      telegram: "t.me",
                    }[key] +
                    "/"
                  }
                  value={options.social[key]}
                  onChange={(value) =>
                    onOptions({ social: { ...options.social, [key]: value } })
                  }
                />
              </label>
            ))}
          </div>
        </Setting>
        <ThemeSectionsEditor options={options} onChange={onOptions} />
        {choice(
          "comments",
          "Comments",
          { native: "Moderated comments", off: "Disabled" },
          "Facebook retired its Comments social plugin in February 2026. Reader comments use the native moderation inbox."
        )}
        <CaptchaOption
          version="v3"
          enabled={options.publishing.recaptchaReports}
          onChange={(recaptchaReports) =>
            onOptions({
              publishing: { ...options.publishing, recaptchaReports },
            })
          }
        />
        <CaptchaOption
          version="v2"
          enabled={options.publishing.recaptchaDownloads}
          onChange={(recaptchaDownloads) =>
            onOptions({
              publishing: { ...options.publishing, recaptchaDownloads },
            })
          }
        />
        {toggle("reports", "Allow readers to report an app")}
        {options.reports &&
          toggle("reportEmail", "Require an email address for reports")}
        <Setting label="Comments and reports">
          <button
            className="cms-btn ap-inline-action"
            type="button"
            aria-expanded={showInbox}
            onClick={() => setShowInbox(!showInbox)}
          >
            {showInbox ? "Close inbox" : "Open moderation inbox"}
          </button>
        </Setting>
        {showInbox && (
          <div className="ap-inbox">
            <FeedbackInbox siteId={site.id} entries={entries} />
          </div>
        )}
        {text(
          "googleVerification",
          "Google site verification",
          false,
          "Paste the verification token from Google Search Console."
        )}
        {text(
          "bingVerification",
          "Bing site verification",
          false,
          "Paste the token from Bing Webmaster Tools."
        )}
        {text(
          "googleAnalyticsId",
          "Google Analytics measurement ID",
          false,
          "Use a G- measurement ID to enable analytics on connected public pages. Local pages and editor previews send no analytics."
        )}
        {toggle("lazyImages", "Lazy-load images")}
        {choice("cardDate", "Post date", {
          none: "Hide date",
          published: "Publication date",
          updated: "Last update",
        })}
        <Setting label="App card details">
          <div className="ap-checkboxes">
            {(
              [
                ["showVersion", "Version"],
                ["showStars", "Star rating"],
                ["showDeveloper", "Developer"],
                ["showSize", "File size"],
              ] as const
            ).map(([key, label]) => (
              <CheckOption
                key={key}
                label={label}
                checked={options[key]}
                onChange={(value) => onOptions({ [key]: value })}
              />
            ))}
          </div>
        </Setting>
        {choice("relatedBy", "Related apps", {
          category: "Same category",
          tag: "Common tags",
          title: "Similar title",
          random: "Random",
        })}
        {choice("ribbonDate", "Updated ribbon date", {
          published: "Publication date",
          updated: "Last modification",
        })}
        {toggle("fixedHeader", "Fixed header")}
        <GridColumns options={options} onChange={onOptions} />
        {toggle("twoLineTitles", "Two-line app titles")}
        {toggle("rounded", "Rounded corners")}
        {toggle("borders", "Show borders")}
        {toggle("instantSearch", "Automatic search results")}
        {choice("width", "Page width", {
          fixed: "Fixed · 1100 px",
          full: "Full width",
          container: "Bootstrap SM · from 576 px",
          "container-md": "Bootstrap MD · from 768 px",
          "container-lg": "Bootstrap LG · from 992 px",
          "container-xl": "Bootstrap XL · from 1200 px",
          "container-xxl": "Bootstrap XXL · from 1400 px",
        }, "Bootstrap containers span the full width below the selected breakpoint, then grow in steps up to 1320 px.")}
        <Setting label="App view">
          <Choice
            label="App view"
            value={theme.layout}
            labels={{ grid: "Vertical cards", list: "Horizontal cards" }}
            onChange={(layout) => onTheme({ layout })}
          />
        </Setting>
        {toggle("mobileMenu", "Fixed mobile menu")}
        <Setting label="Apps to update">
          <CheckOption
            label="Include MOD apps in the update selector"
            checked={options.publishing.includeModsInUpdates}
            onChange={(includeModsInUpdates) =>
              onOptions({
                publishing: { ...options.publishing, includeModsInUpdates },
              })
            }
          />
        </Setting>
        {toggle("infiniteScroll", "Infinite scroll")}
        {toggle(
          "headerSearch",
          "Header search bar",
          "Place search beside the homepage logo and below the navigation on directories, blog posts and pages. With this off, search appears in the banner or below the header."
        )}
        {text("installHelp", "Download and installation instructions", true)}
      </>
    );
  if (group === "home")
    return (
      <>
        <GridColumns options={options} onChange={onOptions} />
        <SiteCategories
          site={site}
          entries={entries}
          options={options}
          onChange={onOptions}
        />
        {toggle(
          "referenceCatalog",
          "Use demo catalog order",
          "Use the reference catalog’s curated app order for its demo entries."
        )}
        <Setting label="Show subheader">
          <CheckOption
            label="Show homepage subheader"
            checked={theme.showHero}
            onChange={(showHero) => onTheme({ showHero })}
          />
        </Setting>
        <Setting label="Title">
          <TextInput
            label="Homepage title"
            value={theme.heroTitle}
            maxLength={250}
            onChange={(heroTitle) => onTheme({ heroTitle })}
          />
        </Setting>
        <Setting label="Description">
          <TextInput
            label="Homepage description"
            value={theme.heroSubtitle}
            maxLength={700}
            multiline
            onChange={(heroSubtitle) => onTheme({ heroSubtitle })}
          />
        </Setting>
        <Setting
          label="Homepage share title"
          help="Leave blank to use the homepage heading, or the website name if the heading is empty."
        >
          <TextInput
            label="Homepage share title"
            value={theme.shareTitle ?? ""}
            maxLength={250}
            onChange={(shareTitle) => onTheme({ shareTitle })}
          />
        </Setting>
        <Setting
          label="Homepage share description"
          help="Leave blank to use the website description, or the homepage description if the website description is empty."
        >
          <TextInput
            label="Homepage share description"
            value={theme.shareDescription ?? ""}
            maxLength={700}
            multiline
            onChange={(shareDescription) => onTheme({ shareDescription })}
          />
        </Setting>
        <DirectoryShareEditor
          key={site.id}
          site={{ ...site, theme }}
          entries={entries}
          onChange={(directoryShares) => onTheme({ directoryShares })}
        />
        <Setting
          label="Cover images"
          help="Choose up to five wide images for the homepage subheader."
        >
          <div className="ap-cover-list">
            {options.covers.map((url, index) => (
              <AssetInput
                key={index}
                label={`Cover ${index + 1}`}
                value={url}
                {...library}
                onChange={(value) =>
                  onOptions({
                    covers: value
                      ? options.covers.map((old, i) =>
                          i === index ? value : old
                        )
                      : options.covers.filter((_, i) => i !== index),
                  })
                }
              />
            ))}
            {options.covers.length < 5 && (
              <AddCover
                {...library}
                onChange={(url) =>
                  onOptions({ covers: [...options.covers, url] })
                }
              />
            )}
          </div>
        </Setting>
        {toggle("showTopRated", "Top rated apps")}
        {toggle("showLatest", "Latest app posts")}
        {count("postsPerPage", "Apps per page", 1, 100)}
        {choice("order", "Order posts", {
          published: "Date published",
          updated: "Date modified",
          random: "Random",
        })}
        {toggle("showMods", "MOD apps section")}
        {toggle("showFeatured", "Show featured posts")}
        <Setting
          label="Featured posts"
          help="Choose up to five published apps."
        >
          <Checklist
            label="Featured posts"
            items={apps.map((item) => ({ id: item.id, name: item.title }))}
            values={options.featuredIds}
            max={5}
            onChange={(featuredIds) => onOptions({ featuredIds })}
          />
        </Setting>
        {toggle("showBlog", "Show blog on homepage")}
        {text("homeIntro", "Content above posts", true)}
        {text("homeOutro", "Content below posts", true)}
      </>
    );
  if (group === "single")
    return (
      <>
        {toggle("singleSubheader", "Show subheader")}
        {toggle("readMore", "Collapse long descriptions")}
        {toggle("shortDescription", "Show short description")}
        {choice("downloadMode", "Download destination", {
          normal: "Direct link",
          internal: "Internal download page",
          double: "Internal page with two steps",
          single: "Standalone download page",
        })}
        {options.downloadMode === "normal" &&
          choice("combinedDownloadMode", "Additional download destination", {
            none: "None",
            internal: "Internal download page",
            double: "Internal page with two steps",
            single: "Standalone download page",
          })}
        {toggle("prettyDownloads", "Use /download/ permalinks")}
        <CaptchaOption
          version="v2"
          enabled={options.publishing.recaptchaDownloads}
          onChange={(recaptchaDownloads) =>
            onOptions({
              publishing: { ...options.publishing, recaptchaDownloads },
            })
          }
        />
        {choice("downloadStyle", "Download link layout", {
          inline: "Inline",
          center: "Centered row",
          column: "Full-width column",
        })}
        {text("downloadLabel", "Download page link text")}
        {text("verifiedText", "Verification text")}
        {toggle("verifiedCenter", "Center verification text")}
        {toggle("showYoutube", "Show YouTube button")}
        <Setting label="Download button text" help="Used for the live game website button unless the app has its own text.">
          <TextInput
            label="Download button text"
            value={options.websiteButtonText}
            maxLength={150}
            onChange={(websiteButtonText) => onOptions({ websiteButtonText })}
          />
        </Setting>
        {count("downloadDelay", "Download timer in seconds", 0, 120, "Set how long readers wait before the download button becomes available. Set to 0 for immediate access.")}
        {count("redirectDelay", "Redirect timer in seconds", 0, 120, "Set how long readers wait after clicking the button. Set to 0 to open the link immediately.")}
        {choice("timerStyle", "Timer design", {
          classic: "Classic",
          ring: "Progress ring",
        })}
        <Setting
          label="Post boxes"
          help="Arrange the sections on each app page. The Download button jumps to Download links."
        >
          <OrderedChoices
            label="Post boxes"
            values={withDownloadSection(options.sections)}
            requiredItem="downloads"
            items={boxes}
            onChange={(sections) => onOptions({ sections })}
          />
        </Setting>
        <Setting label="Download page boxes">
          <OrderedChoices
            label="Download page boxes"
            values={options.downloadSections}
            items={boxes}
            onChange={(downloadSections) => onOptions({ downloadSections })}
          />
        </Setting>
        {toggle("showShare", "Social sharing buttons")}
        <Setting
          label="App information"
          help="Choose and arrange the facts displayed in app details."
        >
          <OrderedChoices
            label="App information"
            values={options.infoFields}
            items={fields}
            onChange={(infoFields) => onOptions({ infoFields })}
          />
        </Setting>
        <Setting
          label="Permanent custom boxes"
          help="Shared sections appear across entries on this website."
        >
          <CustomBoxes
            boxes={options.permanentBoxes}
            onChange={(permanentBoxes) => onOptions({ permanentBoxes })}
            media={media}
            onUpload={onUpload}
          />
        </Setting>
        {count("relatedLimit", "Related app count", 1, 30)}
        {choice("singleSidebar", "App page sidebar", sidebars)}
      </>
    );
  if (group === "history")
    return (
      <>
        {count("versionLimit", "Versions shown per app", 1, 30)}
        {toggle("directVersionLinks", "Open release links directly")}
        {toggle("noindexVersions", "Hide old releases from search engines")}
        <Setting label="Old version page boxes">
          <OrderedChoices
            label="Old version page boxes"
            values={withDownloadSection(options.versionSections)}
            requiredItem="downloads"
            items={boxes}
            onChange={(versionSections) => onOptions({ versionSections })}
          />
        </Setting>
      </>
    );
  if (group === "blog")
    return (
      <>
        {count("homeBlogCount", "Blog posts on homepage", 1, 30)}
        {count("blogPerPage", "Posts per blog page", 1, 100)}
        {toggle("blogSidebar", "Show blog sidebar")}
      </>
    );
  if (group === "colors")
    return (
      <>
        {choice("colorMode", "Site appearance", {
          light: "Light",
          dark: "Dark",
          system: "Follow browser",
        })}
        {toggle("allowModeSwitch", "Let visitors switch appearance")}
        <Setting label="Main color">
          <ColorInput
            label="Main color"
            value={theme.accent}
            onChange={(accent) => onTheme({ accent })}
          />
        </Setting>
        {color("downloadColor", "Download button")}
        {color("newColor", "New ribbon")}
        {color("updatedColor", "Updated ribbon")}
        {color("starColor", "Star rating")}
        {color("modColor", "MOD badge")}
        <Setting label="Site background">
          <ColorInput
            label="Site background"
            value={theme.background}
            onChange={(background) => onTheme({ background })}
          />
        </Setting>
        <Setting label="Site text">
          <ColorInput
            label="Site text"
            value={theme.foreground}
            onChange={(foreground) => onTheme({ foreground })}
          />
        </Setting>
        {(["headingFont", "bodyFont"] as const).map((key) => {
          const label = key === "headingFont" ? "Heading font" : "Body font";
          return (
            <Setting key={key} label={label}>
              <Choice
                label={label}
                value={theme[key]}
                labels={Object.fromEntries(
                  [...new Set([theme[key], ...fontList])].map((font) => [
                    font,
                    font,
                  ])
                )}
                onChange={(font) => onTheme({ [key]: font })}
              />
            </Setting>
          );
        })}
      </>
    );
  if (group === "sidebar")
    return (
      <>
        {choice("sidebar", "Directory sidebar", sidebars)}
        {choice("singleSidebar", "App detail sidebar", sidebars)}
        {toggle("blogSidebar", "Show blog sidebar")}
        <PostSidebarEditor
          kind={sidebarKind}
          onKindChange={onSidebarKindChange}
          options={options}
          site={{ ...site, theme }}
          apps={apps}
          onChange={(widgets) => onOptions({
            postSidebars: { ...options.postSidebars, [sidebarKind]: widgets },
          })}
        />
      </>
    );
  if (group === "ads") {
    const ad = options.ads[placement];
    const patch = (value: Partial<typeof ad>) =>
      onOptions({ ads: { ...options.ads, [placement]: { ...ad, ...value } } });
    return (
      <>
        <Setting label="Ad placement">
          <Choice
            label="Ad placement"
            value={placement}
            labels={adNames}
            onChange={setPlacement}
          />
        </Setting>
        <Setting label="Desktop banner">
          <AssetInput
            {...library}
            label="Desktop banner"
            value={ad.desktop}
            onChange={(desktop) => patch({ desktop })}
          />
        </Setting>
        <Setting label="Mobile banner">
          <AssetInput
            {...library}
            label="Mobile banner"
            value={ad.mobile}
            onChange={(mobile) => patch({ mobile })}
          />
        </Setting>
        <Setting label="Destination URL">
          <TextInput
            label="Ad destination URL"
            type="url"
            placeholder="https://…"
            value={ad.url}
            onChange={(url) => patch({ url })}
          />
        </Setting>
        <Setting label="Image description">
          <TextInput
            label="Banner alt text"
            value={ad.alt}
            onChange={(alt) => patch({ alt })}
          />
        </Setting>
      </>
    );
  }
  if (group === "amp")
    return (
      <>
        {toggle(
          "amp",
          "Enable AMP entry pages",
          "Creates a mobile AMP alternative for each published page and post. AMP pages load the official AMP runtime."
        )}
        {options.amp && published[0] && (
          <Setting label="Example entry">
            <span>
              /sites/{site.slug}/{published[0].slug}/amp
            </span>
          </Setting>
        )}
      </>
    );
  if (group === "menus")
    return (
      <MenuEditor
        site={{ ...site, theme: { ...theme, appfire: options } }}
        options={options}
        entries={entries}
        onChange={onOptions}
      />
    );
  if (group === "footer")
    return (
      <FooterEditor
        site={{ ...site, theme: { ...theme, appfire: options } }}
        options={options}
        entries={published}
        apps={apps}
        onChange={onOptions}
        {...library}
      />
    );
  return (
    <>
      <Setting label="Theme name">
        <TextInput
          label="Theme name"
          value={theme.name}
          maxLength={100}
          onChange={(name) => onTheme({ name })}
        />
      </Setting>
      <Setting label="Site">
        <span>{site.name}</span>
      </Setting>
      <Setting label="Public route">
        <a href={`/sites/${site.slug}`} target="_blank" rel="noreferrer">
          /sites/{site.slug}
        </a>
      </Setting>
      <Setting label="Published posts">
        <span>{published.filter((item) => item.type === "post").length}</span>
      </Setting>
      <Setting label="Media library">
        <span>{media.length} images</span>
      </Setting>
      <Setting label="Accepted image formats">
        <span>JPEG, PNG, WebP</span>
      </Setting>
      <Setting label="Maximum image upload">
        <span>8 MB</span>
      </Setting>
    </>
  );
}

function AddCover({
  media,
  onUpload,
  onChange,
}: ThemeMedia & { onChange: (url: string) => void }) {
  const [adding, setAdding] = useState(false);
  return adding ? (
    <MediaPicker
      media={media}
      onUpload={onUpload}
      onClose={() => setAdding(false)}
      onPick={(asset) => {
        onChange(asset.url);
        setAdding(false);
      }}
    />
  ) : (
    <button className="cms-btn" type="button" onClick={() => setAdding(true)}>
      <Plus size={15} />
      Add cover image
    </button>
  );
}
