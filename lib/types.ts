export type AppSection =
  | "description"
  | "news"
  | "screenshots"
  | "video"
  | "downloads"
  | "versions"
  | "related";
export type AppInfoField =
  | "publisher"
  | "version"
  | "android"
  | "size"
  | "releaseDate"
  | "updatedDate"
  | "installs"
  | "price";
export type SocialNetwork =
  "facebook" | "x" | "instagram" | "youtube" | "pinterest" | "telegram";
export type EntryAdPlacement = (typeof import("./theme-defaults").entryAdPlacements)[number];
export type AdPlacement = EntryAdPlacement | "home";
export interface AdBanner {
  desktop: string;
  mobile: string;
  url: string;
  alt: string;
}
export type ThemeLabel = keyof typeof import("./theme-sections").themeSectionNames;
export type MenuLocation = "header" | "footer" | "mobile";
export interface MenuItem {
  icon?: string;
  id: string;
  label: string;
  url: string;
  parentId?: string;
}
export interface ContentBox {
  id: string;
  title: string;
  blocks: Block[];
  after: AppSection | "top" | "bottom";
  onDownload: boolean;
  onVersion: boolean;
}
export interface CategoryChange {
  name: string;
  aliases: string[];
  hidden: boolean;
}
export type PostSidebarKind = "app" | "blog";
export type PostWidgetKind = (typeof import("./post-sidebar").postWidgetKinds)[number];
export interface PostSidebarWidget {
  kind: PostWidgetKind;
  title?: string;
  limit?: number;
  categories?: string[];
  appIds?: string[];
  text?: string;
}
export type FooterColumnKind = (typeof import("./footer").footerColumnKinds)[number];
export interface FooterColumn {
  kind: FooterColumnKind;
  title?: string;
  limit?: number;
  categories?: string[];
  appIds?: string[];
  text?: string;
}
export interface AppfireOptions {
  publishing: import("./publishing-options").PublishingOptions;
  referenceCatalog: boolean;
  permanentBoxes: ContentBox[];
  menus: Record<MenuLocation, MenuItem[]>;
  logo: string;
  favicon: string;
  comments: "native" | "off";
  reports: boolean;
  reportEmail: boolean;
  googleVerification: string;
  bingVerification: string;
  googleAnalyticsId: string;
  googleSearchId: string;
  amp: boolean;
  colorMode: "light" | "dark" | "system";
  allowModeSwitch: boolean;
  downloadColor: string;
  newColor: string;
  updatedColor: string;
  starColor: string;
  modColor: string;
  fixedHeader: boolean;
  showHeaderMenu?: boolean;
  headerSearch: boolean;
  instantSearch: boolean;
  mobileMenu: boolean;
  desktopColumns: number;
  mobileColumns: number;
  twoLineTitles: boolean;
  rounded: boolean;
  borders: boolean;
  width: import("./theme-layout").PageWidth;
  sidebar: "none" | "left" | "right";
  lazyImages: boolean;
  cardDate: "none" | "published" | "updated";
  showVersion: boolean;
  showStars: boolean;
  showDeveloper: boolean;
  showSize: boolean;
  ribbonDate: "published" | "updated";
  showFeatured: boolean;
  covers: string[];
  showTopRated: boolean;
  showLatest: boolean;
  postsPerPage: number;
  order: "published" | "updated" | "random";
  categoryBar: boolean;
  catalogCategories: string[];
  categoryChanges: CategoryChange[];
  categories: string[];
  showMods: boolean;
  featuredIds: string[];
  homeCategories: string[];
  categoryLimit: number;
  homeIntro: string;
  homeOutro: string;
  infiniteScroll: boolean;
  showBlog: boolean;
  homeBlogCount: number;
  blogPerPage: number;
  blogSidebar: boolean;
  singleSubheader: boolean;
  readMore: boolean;
  shortDescription: boolean;
  showShare: boolean;
  relatedBy: "category" | "tag" | "title" | "random";
  relatedLimit: number;
  sections: AppSection[];
  infoFields: AppInfoField[];
  singleSidebar: "none" | "left" | "right";
  postSidebars?: Partial<Record<PostSidebarKind, PostSidebarWidget[]>>;
  downloadSections: AppSection[];
  labels: Record<ThemeLabel, string>;
  removedThemeSections?: ThemeLabel[];
  shareColors: "gray" | "brand";
  timerStyle: "classic" | "ring";
  downloadMode: "normal" | "internal" | "double" | "single";
  prettyDownloads: boolean;
  downloadStyle: "inline" | "center" | "column";
  downloadDelay: number;
  redirectDelay: number;
  downloadLabel: string;
  websiteButtonText: string;
  verifiedText: string;
  verifiedCenter: boolean;
  installHelp: string;
  telegramText: string;
  showTelegram: boolean;
  showYoutube: boolean;
  noindexVersions: boolean;
  versionSections: AppSection[];
  combinedDownloadMode: "none" | "internal" | "double" | "single";
  versionLimit: number;
  directVersionLinks: boolean;
  social: Record<SocialNetwork, string>;
  footerText: string;
  footerCreditUrl?: string;
  footerColumns?: FooterColumn[];
  footerLogo?: string;
  showFooterLogo?: boolean;
  showFooterLinks?: boolean;
  showFooterCredit?: boolean;
  ads: Record<AdPlacement, AdBanner>;
}

export interface AppLink {
  label: string;
  url: string;
}
export interface AppScreenshot {
  url: string;
  alt: string;
}
export interface AppVersion {
  shareTitle?: string;
  shareDescription?: string;
  size?: string;
  android?: string;
  version: string;
  date: string;
  url: string;
}
export type SavedAppfireOptions = Omit<AppfireOptions, "catalogCategories" | "categoryChanges" | "websiteButtonText"> & {
  catalogCategories?: string[];
  categoryChanges?: CategoryChange[];
  websiteButtonText?: string;
};

export interface DirectoryShare {
  kind: "blog" | "games" | "category" | "developer" | "tag" | "search";
  topic?: string;
  title: string;
  description: string;
}

export interface Theme {
  name: string;
  accent: string;
  background: string;
  foreground: string;
  headingFont: string;
  bodyFont: string;
  layout: "grid" | "list";
  showHero: boolean;
  heroTitle: string;
  heroSubtitle: string;
  shareTitle?: string;
  shareDescription?: string;
  directoryShares?: DirectoryShare[];
  appfire?: SavedAppfireOptions;
}

export interface Site {
  id: string;
  /** Request-specific address attached to published site views by the server. */
  publicAddress?: { hostname: string; atRoot: boolean };
  /** Set by the server when a public page uses the hosted database. */
  connectedReader?: boolean;
  /** Cover selected for this reader response, shared by SSR and hydration. */
  readerCover?: string;
  revision?: string;
  name: string;
  slug: string;
  domain: string;
  description: string;
  theme: Theme;
}

export type InlineField = "text" | "answer" | number;

export interface InlineMarks {
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  href?: string;
}

export interface InlineFormat extends InlineMarks {
  field: InlineField;
  /** UTF-16 offsets in the field, with an exclusive end. */
  from: number;
  to: number;
}

export interface Block {
  id: string;
  type: "paragraph" | "heading" | "quote" | "list" | "image" | "faq" | "game";
  text: string;
  url?: string;
  alt?: string;
  level?: 2 | 3;
  items?: string[];
  ordered?: boolean;
  answer?: string;
  /** Omitted on legacy blocks that store formatting as inline markup. */
  formatting?: InlineFormat[];
  softwareType?: "game" | "application";
  publisher?: string;
  version?: string;
  android?: string;
  storeUrl?: string;
  liveWebsiteUrl?: string;
  websiteButtonText?: string;
  websiteRedirectDelay?: number;
  size?: string;
  releaseDate?: string;
  updatedDate?: string;
  installs?: string;
  price?: string;
  rating?: number;
  ratingCount?: number;
  mod?: boolean;
  news?: string;
  videoUrl?: string;
  downloads?: AppLink[];
  downloadShareTitle?: string;
  downloadShareDescription?: string;
  downloadContent?: Block[];
  screenshots?: AppScreenshot[];
  versions?: AppVersion[];
}

export interface Seo {
  title: string;
  description: string;
  shareTitle?: string;
  shareDescription?: string;
  canonical: string;
  noindex: boolean;
}

export interface Entry {
  id: string;
  siteId: string;
  type: "post" | "page";
  title: string;
  slug: string;
  excerpt: string;
  status: "draft" | "published";
  category: string;
  coverImage: string;
  author: string;
  createdAt: string;
  publishedAt?: string;
  updatedAt: string;
  blocks: Block[];
  seo: Seo;
  disabledAds?: EntryAdPlacement[];
  customBoxes?: ContentBox[];
  postKind?: "app" | "blog";
  tags?: string[];
}

export interface MediaAsset {
  id: string;
  siteId: string;
  url: string;
  name: string;
  alt: string;
  size: number;
  createdAt: string;
  uploadContext?: import("./media-context").MediaUploadContext;
}

export interface AdminAccessUser {
  email: string;
  name: string;
  enabled: boolean;
  isSuperAdmin: boolean;
}

export interface Workspace {
  sites: Site[];
  entries: Entry[];
  media: MediaAsset[];
  mode: "local" | "connected";
  googleSignIn?: boolean;
  user: { name: string; email: string; isSuperAdmin?: boolean } | null;
}

export interface UploadReceipt extends Workspace {
  uploadedAssetId: string;
}
