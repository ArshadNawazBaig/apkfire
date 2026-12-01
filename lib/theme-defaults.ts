import { boxesWithCurrentArtwork, canonicalArtworkUrl, currentThemeKey } from "./theme-compatibility";
import {publishingOptions} from "./publishing-options";
import { defaultThemeLabels } from "./theme-sections";
import { resolvedCategoryNames } from "./categories";
import type {
  AdBanner,
  AppInfoField,
  AppSection,
  AppfireOptions,
  Entry,
  EntryAdPlacement,
  Site,
  Theme,
} from "./types";

export const DEFAULT_THEME_NAME = "Appfire";
export const referenceBranding = {
  heroTitle: `Theme ${DEFAULT_THEME_NAME} for Android Apps`,
  logo: "/artwork/appfire-logo.png",
  footerText: `© Copyright 2025 - ${DEFAULT_THEME_NAME} Theme`,
};

export const entryAdPlacements = ["header", "single", "singleMiddle", "sidebar", "footer"] as const;

export function disabledEntryAds(entry: Pick<Entry, "disabledAds">): readonly EntryAdPlacement[] {
  // An explicit empty list enables every placement. An unconfigured entry starts with ads off.
  return entry.disabledAds ?? entryAdPlacements;
}

export const gridColumns = {
  desktopColumns: { from: 2, to: 12, initial: 10 },
  mobileColumns: { from: 1, to: 4, initial: 3 },
} as const;

export const appSections: AppSection[] = [
  "description",
  "news",
  "video",
  "screenshots",
  "downloads",
  "versions",
  "related",
];
export const appInfoFields: AppInfoField[] = [
  "publisher",
  "releaseDate",
  "updatedDate",
  "size",
  "version",
  "android",
  "installs",
  "price",
];
const blankBanner = (): AdBanner => ({
  desktop: "",
  mobile: "",
  alt: "",
  url: "",
});

function appfireDefaults(): AppfireOptions {
  return {
    publishing: publishingOptions(),
    permanentBoxes: [],
    referenceCatalog: false,
    menus: { header: [], footer: [], mobile: [] },
    logo: "",
    favicon: "",
    comments: "native",
    reports: true,
    reportEmail: false,
    googleVerification: "",
    bingVerification: "",
    googleAnalyticsId: "",
    googleSearchId: "",
    amp: false,
    colorMode: "dark",
    allowModeSwitch: true,
    downloadColor: "#0f856d",
    newColor: "#d22222",
    updatedColor: "#1a8500",
    starColor: "#f9d418",
    modColor: "#1a8500",
    fixedHeader: true,
    headerSearch: true,
    instantSearch: true,
    mobileMenu: true,
    desktopColumns: gridColumns.desktopColumns.initial,
    mobileColumns: gridColumns.mobileColumns.initial,
    twoLineTitles: false,
    rounded: true,
    borders: false,
    width: "full",
    sidebar: "none",
    lazyImages: true,
    cardDate: "none",
    showVersion: true,
    showStars: true,
    showDeveloper: true,
    showSize: false,
    ribbonDate: "updated",
    covers: ["/artwork/arcade-cover.webp"],
    showFeatured: true,
    showTopRated: true,
    showLatest: true,
    postsPerPage: 30,
    order: "updated",
    categoryBar: true,
    catalogCategories: [],
    categoryChanges: [],
    categories: [],
    showMods: false,
    featuredIds: [],
    homeCategories: [],
    categoryLimit: 10,
    homeIntro: "",
    homeOutro: "",
    infiniteScroll: false,
    showBlog: true,
    homeBlogCount: 4,
    blogPerPage: 12,
    blogSidebar: true,
    singleSubheader: false,
    singleSidebar: "right",
    readMore: true,
    shortDescription: true,
    showShare: true,
    relatedBy: "category",
    relatedLimit: 6,
    sections: [...appSections],
    infoFields: [...appInfoFields],
    downloadMode: "normal",
    prettyDownloads: false,
    downloadStyle: "inline",
    downloadSections: ["downloads", "versions", "related"],
    downloadDelay: 0,
    redirectDelay: 0,
    downloadLabel: "Download APK",
    websiteButtonText: "Download Now",
    verifiedText: "",
    verifiedCenter: false,
    installHelp: "",
    telegramText: "Join our Telegram group",
    showTelegram: false,
    showYoutube: false,
    noindexVersions: true,
    versionSections: ["description", "downloads", "related"],
    combinedDownloadMode: "none",
    versionLimit: 5,
    directVersionLinks: false,
    footerText: "",
    labels: { ...defaultThemeLabels },
    shareColors: "gray",
    timerStyle: "classic",
    social: {
      facebook: "",
      x: "",
      instagram: "",
      youtube: "",
      pinterest: "",
      telegram: "",
    },
    ads: {
      header: blankBanner(),
      home: blankBanner(),
      single: blankBanner(),
      singleMiddle: blankBanner(),
      sidebar: blankBanner(),
      footer: blankBanner(),
    },
  };
}

export function getAppfireOptions(theme: Pick<Theme, "appfire">): AppfireOptions {
  const defaults = appfireDefaults();
  const saved = theme.appfire;
  if (!saved) return defaults;
  const legacyLabel = typeof saved.downloadLabel === "string" ? saved.downloadLabel.trim() : "";
  const ads = defaults.ads;
  for (const key of Object.keys(ads) as (keyof typeof ads)[]) {
    ads[key] = { ...ads[key], ...saved.ads?.[key] };
  }
  const options: AppfireOptions = {
    ...defaults,
    ...saved,
    websiteButtonText: saved.websiteButtonText ?? (
      legacyLabel && legacyLabel !== defaults.downloadLabel ? legacyLabel : defaults.websiteButtonText
    ),
    catalogCategories: saved.catalogCategories ?? [],
    categoryChanges: saved.categoryChanges ?? [],
    publishing: publishingOptions(saved.publishing),
    menus: { ...defaults.menus, ...saved.menus },
    social: { ...defaults.social, ...saved.social },
    labels: { ...defaults.labels, ...saved.labels },
    ads,
  };
  if (options.referenceCatalog) {
    if (options.footerText === "© Copyright 2025 - Appyn Theme") options.footerText = referenceBranding.footerText;
  }
  return options;
}

export function defaultTheme(): Theme {
  return {
    name: DEFAULT_THEME_NAME,
    accent: "#1bbc9b",
    background: "#1d222d",
    foreground: "#d8d2d2",
    headingFont: "Open Sans",
    bodyFont: "Open Sans",
    layout: "grid",
    showHero: true,
    heroTitle: "Android apps and games",
    heroSubtitle:
      "Explore Android games by category and discover your next favorite. Browse game details, compare versions and device requirements, and find the publisher’s official download link. Open a guide for quick tips and answers, or browse the latest additions to the library.",
    appfire: appfireDefaults(),
  };
}

const legacy = {
  name: "Arcade",
  accent: "#166557",
  background: "#f7f8f4",
  foreground: "#182620",
  headingFont: "DM Sans",
  bodyFont: "DM Sans",
  heroTitle: "Find your next game.",
  heroSubtitle:
    "Field guides, hidden gems and the games we keep coming back to on Android.",
};

// Old records have no theme options. Compare individual starter values so a
// site that changed only the accent or text keeps those edits upon upgrade.
export function normalizeSite(site: Site): Site {
  const next = defaultTheme();
  const existing = currentThemeKey(site.theme ?? next);
  const options = getAppfireOptions(existing);
  options.logo = canonicalArtworkUrl(options.logo);
  options.favicon = canonicalArtworkUrl(options.favicon);
  if (options.footerLogo) options.footerLogo = canonicalArtworkUrl(options.footerLogo);
  options.covers = options.covers.map(canonicalArtworkUrl);
  options.permanentBoxes = boxesWithCurrentArtwork(options.permanentBoxes);
  for (const banner of Object.values(options.ads)) {
    banner.desktop = canonicalArtworkUrl(banner.desktop);
    banner.mobile = canonicalArtworkUrl(banner.mobile);
  }
  const theme: Theme = {
    ...next,
    ...existing,
    appfire: options,
  };
  if (theme.name === "Appyn") theme.name = DEFAULT_THEME_NAME;
  if (theme.appfire?.referenceCatalog && theme.heroTitle === "Theme Appyn for Android Apps") {
    theme.heroTitle = referenceBranding.heroTitle;
  }
  if (!existing.appfire) {
    for (const key of Object.keys(legacy) as (keyof typeof legacy)[]) {
      if (existing[key] === legacy[key]) theme[key] = next[key];
    }
    if (
      existing.headingFont === "Space Grotesk" &&
      existing.bodyFont === "Inter" &&
      existing.name === legacy.name
    ) {
      theme.headingFont = next.headingFont;
      theme.bodyFont = next.bodyFont;
    }
  }
  return { ...site, theme };
}

export function entryKind(
  entry: Pick<Entry, "postKind" | "blocks">,
): "app" | "blog" {
  return (
    entry.postKind ??
    (entry.blocks.some((block) => block.type === "game") ? "app" : "blog")
  );
}

export function normalizeEditedSite(site: Site, previous?: Site): Site {
  // Older editors omit share settings. An empty string from the current editor clears an override.
  if (previous) {
    site = {
      ...site,
      theme: {
        ...site.theme,
        shareTitle: site.theme.shareTitle ?? previous.theme.shareTitle,
        shareDescription: site.theme.shareDescription ?? previous.theme.shareDescription,
        directoryShares: site.theme.directoryShares ?? previous.theme.directoryShares,
      },
    };
  }
  if (!site.theme.appfire && previous?.theme.appfire) {
    const upgraded = normalizeSite(site);
    return normalizeSite({
      ...upgraded,
      theme: { ...upgraded.theme, appfire: previous.theme.appfire },
    });
  }
  const upgraded = normalizeSite(site);
  const options = getAppfireOptions(upgraded.theme);
  const stored = previous?.theme.appfire;
  const input = site.theme.appfire;
  // Older editors omit these settings. Empty lists, empty logos and false are deliberate edits.
  options.showHeaderMenu = input?.showHeaderMenu ?? stored?.showHeaderMenu;
  options.footerColumns = input?.footerColumns ?? stored?.footerColumns;
  if (input?.footerLogo === undefined && previous?.theme.appfire?.footerLogo !== undefined) {
    options.footerLogo = canonicalArtworkUrl(previous.theme.appfire.footerLogo);
  }
  options.footerCreditUrl = input?.footerCreditUrl ?? stored?.footerCreditUrl;
  options.showFooterLogo = input?.showFooterLogo ?? stored?.showFooterLogo;
  options.showFooterLinks = input?.showFooterLinks ?? stored?.showFooterLinks;
  options.showFooterCredit = input?.showFooterCredit ?? stored?.showFooterCredit;
  if (stored?.postSidebars) {
    options.postSidebars = { ...stored.postSidebars, ...input?.postSidebars };
  }
  if (input?.removedThemeSections === undefined && stored?.removedThemeSections !== undefined) {
    options.removedThemeSections = [...stored.removedThemeSections];
  }
  if (input?.websiteButtonText === undefined && stored?.websiteButtonText !== undefined) {
    options.websiteButtonText = stored.websiteButtonText;
  }
  if (input?.catalogCategories === undefined && stored?.catalogCategories) {
    options.catalogCategories = [...stored.catalogCategories];
  }
  if (input?.categoryChanges === undefined && stored?.categoryChanges) {
    options.categoryChanges = stored.categoryChanges;
  }
  if (options.categoryChanges.length) {
    options.catalogCategories = resolvedCategoryNames(options, options.catalogCategories);
    options.categories = resolvedCategoryNames(options, options.categories);
    options.homeCategories = resolvedCategoryNames(options, options.homeCategories);
  }
  return { ...upgraded, theme: { ...upgraded.theme, appfire: options } };
}
