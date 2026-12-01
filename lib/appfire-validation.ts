import {publishingSchema} from "./publishing-validation";
import { validMenuStructure } from "./menu-structure";
import { z } from "zod";
import type { AppfireOptions, SavedAppfireOptions } from "./types";
import { getAppfireOptions, gridColumns } from "./theme-defaults";
import { maxPostWidgetItems, postWidgetKinds } from "./post-sidebar";
import { footerColumnKinds } from "./footer";
import { themeSectionKeys } from "./theme-sections";
import { pageWidthChoices } from "./theme-layout";
import {
  categoryKey,
  categoryName,
  categoryNameError,
  maxCatalogCategories,
  maxCategoryChanges,
  maxCategoryHistory,
  validCategoryHistory,
} from "./categories";

import {
  color,
  externalUrl,
  imageUrl,
  idSchema,
  secureLink,
  section,
  timerSeconds,
  websiteButtonText,
} from "./field-validation";
import { boxList } from "./block-validation";
export { color, externalUrl, imageUrl, secureLink } from "./field-validation";
const info = z.enum([
  "publisher",
  "version",
  "android",
  "size",
  "releaseDate",
  "updatedDate",
  "installs",
  "price",
]);
const distinct = <T>(values: T[]) => values.length === new Set(values).size;
const sections = z
  .array(section)
  .max(7)
  .refine(distinct, "Each section can appear once.");
const short = z.string().max(150);
const categories = z
  .array(z.string().trim().min(1).max(120))
  .max(50)
  .refine(distinct);
const categoryLabel = z.string().transform(categoryName).refine(
    (name) => !categoryNameError(name),
    "Choose a valid category name of up to 120 characters.",
  );
const registry = z
  .array(categoryLabel)
  .max(maxCatalogCategories)
  .refine((names) => distinct(names.map(categoryKey)), "Each category needs a unique name.");
const categoryChanges = z.array(z.object({
  name: categoryLabel,
  aliases: z.array(categoryLabel).max(maxCategoryHistory),
  hidden: z.boolean(),
})).max(maxCategoryChanges).refine(validCategoryHistory, "Category names and historical aliases must belong to one category each.");
const flag = z.boolean();
const side = z.enum(["none", "left", "right"]);
const count = (max: number) => z.number().int().min(1).max(max);
const widgetFields = {
  title: short.optional(),
  limit: count(maxPostWidgetItems).optional(),
  categories: registry.optional(),
  appIds: z.array(idSchema).max(maxPostWidgetItems).refine(distinct).optional(),
  text: z.string().max(5000).optional(),
};
const postWidget = z.object({ kind: z.enum(postWidgetKinds), ...widgetFields });
const footerColumns = z.array(z.object({ kind: z.enum(footerColumnKinds), ...widgetFields }))
  .max(footerColumnKinds.length)
  .refine((columns) => distinct(columns.map((column) => column.kind)), "Each footer column can appear once.");
const postWidgets = z.array(postWidget).max(postWidgetKinds.length).refine(
  (widgets) => distinct(widgets.map((widget) => widget.kind)),
  "Each sidebar widget can appear once.",
);
const banner = z.object({
  desktop: imageUrl,
  mobile: imageUrl,
  url: secureLink,
  alt: z.string().max(500),
});

const menuId = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const menuPath = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/[\\\u0000-\u001f\u007f]/.test(value)) return false;
    if(value==="#") return true;
    if (/^https:\/\//i.test(value)) return externalUrl(value);
    if (!(value.startsWith("?") || /^\/(?!\/)/.test(value))) return false;
    try {
      const normalized = new URL(value, "https://studio.invalid");
      return (
        normalized.origin === "https://studio.invalid" &&
        !/[/]\.{1,2}(?:[/#?]|$)/.test(decodeURIComponent(value))
      );
    } catch {
      return false;
    }
  }, "Choose a site path or HTTPS link.");
const menuItem = z.object({
  icon: z.string().max(90).regex(/^(?:brand:)?[a-z0-9][a-z0-9-]*$/).optional(),
  id: menuId,
  label: z.string().trim().min(1).max(100),
  url: menuPath,
  parentId: menuId.optional(),
});
function menu(header: boolean) {
  return z
    .array(menuItem)
    .max(30)
    .refine(items => validMenuStructure(items,header), "Use unique items and up to three menu levels in the header.");

}

const appfire = z.object({
  publishing:publishingSchema,
  referenceCatalog: flag.default(false),
  permanentBoxes: boxList,
  menus: z.object({
    header: menu(true),
    footer: menu(false),
    mobile: menu(false),
  }),
  comments: z.enum(["native", "off"]),
  reports: flag,
  reportEmail: flag,
  amp: flag,
  googleAnalyticsId: z.string().regex(/^(?:G-[A-Z0-9]{1,14})?$/),
  googleSearchId: z.string().regex(/^(?:[A-Za-z0-9:_-]{4,64})?$/),
  googleVerification: z
    .string()
    .max(256)
    .regex(/^[A-Za-z0-9_-]*$/),
  bingVerification: z
    .string()
    .max(256)
    .regex(/^[A-Za-z0-9_-]*$/),
  logo: imageUrl,
  favicon: imageUrl,
  colorMode: z.enum(["light", "dark", "system"]),
  allowModeSwitch: flag,
  downloadColor: color,
  newColor: color,
  updatedColor: color,
  starColor: color,
  modColor: color,
  fixedHeader: flag,
  showHeaderMenu: flag.optional(),
  headerSearch: flag,
  instantSearch: flag,
  mobileMenu: flag,
  desktopColumns: z.number().int().min(gridColumns.desktopColumns.from).max(gridColumns.desktopColumns.to),
  mobileColumns: z.number().int().min(gridColumns.mobileColumns.from).max(gridColumns.mobileColumns.to),
  twoLineTitles: flag,
  rounded: flag,
  borders: flag,
  width: z.enum(pageWidthChoices),
  sidebar: side,
  lazyImages: flag,
  cardDate: z.enum(["none", "published", "updated"]),
  showVersion: flag,
  showStars: flag,
  showDeveloper: flag,
  showSize: flag,
  ribbonDate: z.enum(["published", "updated"]),
  showFeatured: flag,
  covers: z.array(imageUrl.nonempty()).max(5),
  showTopRated: flag,
  showLatest: flag,
  postsPerPage: count(100),
  order: z.enum(["published", "updated", "random"]),
  categoryBar: flag,
  catalogCategories: registry.optional(),
  categoryChanges: categoryChanges.optional(),
  categories,
  showMods: flag,
  featuredIds: z
    .array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/))
    .max(5)
    .refine(distinct),
  homeCategories: categories,
  categoryLimit: count(30),
  homeIntro: z.string().max(5000),
  homeOutro: z.string().max(5000),
  infiniteScroll: flag,
  showBlog: flag,
  homeBlogCount: count(30),
  blogPerPage: count(100),
  blogSidebar: flag,
  singleSubheader: flag,
  singleSidebar: side,
  postSidebars: z.object({ app: postWidgets.optional(), blog: postWidgets.optional() }).optional(),
  readMore: flag,
  shortDescription: flag,
  showShare: flag,
  relatedBy: z.enum(["category", "tag", "title", "random"]),
  relatedLimit: count(30),
  sections,
  infoFields: z.array(info).max(8).refine(distinct),
  downloadSections: sections,
  downloadMode: z.enum(["normal", "internal", "double", "single"]),
  prettyDownloads: flag,
  downloadStyle: z.enum(["inline", "center", "column"]),
  downloadDelay: timerSeconds,
  redirectDelay: timerSeconds,
  downloadLabel: short,
  websiteButtonText: websiteButtonText.min(1, "Enter the download button text.").optional(),
  verifiedText: z.string().max(500),
  verifiedCenter: flag,
  installHelp: z.string().max(5000),
  telegramText: short,
  showTelegram: flag,
  showYoutube: flag,
  versionLimit: count(30),
  directVersionLinks: flag,
  noindexVersions: flag,
  versionSections: sections,
  combinedDownloadMode: z.enum(["none", "internal", "double", "single"]),
  social: z.object({
    facebook: secureLink,
    x: secureLink,
    instagram: secureLink,
    youtube: secureLink,
    pinterest: secureLink,
    telegram: secureLink,
  }),
  footerText: z.string().max(2000),
  footerCreditUrl: secureLink.optional(),
  footerColumns: footerColumns.optional(),
  footerLogo: imageUrl.optional(),
  showFooterLogo: flag.optional(),
  showFooterLinks: flag.optional(),
  showFooterCredit: flag.optional(),
  shareColors: z.enum(["gray", "brand"]),
  timerStyle: z.enum(["classic", "ring"]),
  labels: z.object({
    topRated: short,
    latest: short,
    featured: short,
    blog: short,
    mods: short,
    search: short,
    related: short,
    versions: short,
  }),
  removedThemeSections: z.array(z.enum(themeSectionKeys))
    .max(themeSectionKeys.length)
    .refine(distinct, "Each removed section can appear once.")
    .optional(),
  ads: z.object({
    header: banner,
    home: banner,
    single: banner,
    singleMiddle: banner.default({desktop:"",mobile:"",url:"",alt:""}),
    sidebar: banner,
    footer: banner,
  }),
}) satisfies z.ZodType<SavedAppfireOptions>;

// Stored versions can precede a setting. Fill omissions before validating
// every resulting URL, enum and numeric field, including nested banner slots.
export const appfireSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const appfire = value as AppfireOptions;
  // Preserve fields an older settings client omits so persistence can retain
  // the current site's values on update.
  return {
    ...getAppfireOptions({ appfire }),
    websiteButtonText: appfire.websiteButtonText,
    catalogCategories: appfire.catalogCategories,
    categoryChanges: appfire.categoryChanges,
  };
}, appfire);
