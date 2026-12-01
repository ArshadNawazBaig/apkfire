import { z } from "zod";
import { currentThemeKey, entryWithCurrentArtwork } from "./theme-compatibility";
import { appfireSchema } from "./appfire-validation";
import {
  color,
  externalUrl,
  idSchema,
  imageUrl as image,
} from "./field-validation";
import { block, boxList } from "./block-validation";
import { categoryKey, categoryName, categoryNameError, maxCategoryLength } from "./categories";
import { entryAdPlacements } from "./theme-defaults";
export { idSchema } from "./field-validation";

const slug = z
  .string()
  .max(140)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and hyphens for the slug.",
  );
const font = z
  .string()
  .min(1)
  .max(150)
  .regex(/^[\w ,"'-]+$/, "Choose a valid font family.");
const directoryShare = z.object({
  kind: z.enum(["blog", "games", "category", "developer", "tag", "search"]),
  topic: z.string().trim().min(1).max(150).optional(),
  title: z.string().trim().max(250),
  description: z.string().trim().max(700),
}).refine(
  (share) => !share.topic || ["category", "developer", "tag"].includes(share.kind),
  "Only category, developer and tag previews can specify a topic.",
);
const directoryShares = z.array(directoryShare).max(500).refine((shares) => {
  const keys = shares.map(({ kind, topic = "" }) =>
    JSON.stringify([kind, kind === "category" ? categoryKey(topic) : topic]),
  );
  return new Set(keys).size === shares.length;
}, "Each directory can have one link preview.").transform((shares) =>
  shares.filter((share) => share.title || share.description),
);

const theme = z.preprocess((value) => currentThemeKey(value), z.object({
  name: z.string().trim().min(1).max(100),
  appfire: appfireSchema.optional(),
  accent: color,
  background: color,
  foreground: color,
  headingFont: font,
  bodyFont: font,
  layout: z.enum(["grid", "list"]),
  showHero: z.boolean(),
  heroTitle: z.string().max(250),
  heroSubtitle: z.string().max(700),
  shareTitle: z.string().trim().max(250).optional(),
  shareDescription: z.string().trim().max(700).optional(),
  directoryShares: directoryShares.optional(),
}));
export const siteSchema = z.object({
  id: idSchema,
  revision: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  slug,
  domain: z
    .string()
    .trim()
    .max(253)
    .refine(
      (value) =>
        !value ||
        /^(?:localhost|[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)*)(?::\d{1,5})?$/i.test(
          value,
        ),
      "Use a domain name such as example.com.",
    ),
  description: z.string().max(1000),
  theme,
});
const date = z
  .string()
  .max(40)
  .refine((value) => Number.isFinite(Date.parse(value)), "Use a valid date.");
export const entrySchema = z.object({
  id: idSchema,
  siteId: idSchema,
  type: z.enum(["post", "page"]),
  title: z.string().trim().min(1).max(300),
  slug,
  excerpt: z.string().max(3500),
  status: z.enum(["draft", "published"]),
  category: z.string().transform(categoryName).pipe(
    z.string().max(maxCategoryLength).refine((name) => !name || !categoryNameError(name), "Choose a valid category name."),
  ),
  coverImage: image,
  author: z.string().max(150),
  createdAt: date,
  updatedAt: date,
  blocks: z.array(block).max(500),
  disabledAds: z
    .array(z.enum(entryAdPlacements))
    .max(entryAdPlacements.length)
    .refine((items) => new Set(items).size === items.length)
    .optional(),
  customBoxes: boxList.optional(),
  postKind: z.enum(["app", "blog"]).optional(),
  tags: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  seo: z.object({
    title: z.string().max(300),
    description: z.string().max(1500),
    shareTitle: z.string().trim().max(250).optional(),
    shareDescription: z.string().trim().max(700).optional(),
    canonical: z
      .string()
      .max(2048)
      .refine(
        (value) => !value || externalUrl(value),
        "Use a full, secure canonical URL.",
      ),
    noindex: z.boolean(),
  }),
}).transform(entryWithCurrentArtwork);
export const mutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("saveSite"),
    site: siteSchema,
    seedDemo: z.literal(true).optional(),
    expectedRevision: z.uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("deleteSite"),
    siteId: idSchema,
    expectedRevision: z.uuid().nullable(),
  }),
  z.object({
    action: z.literal("saveEntry"),
    siteId: idSchema,
    entry: entrySchema,
    expectedUpdatedAt: date.nullable().optional(),
  }),
  z.object({
    action: z.literal("deleteEntry"),
    siteId: idSchema,
    id: idSchema,
    expectedUpdatedAt: date.optional(),
  }),
  z.object({
    action: z.literal("updateMedia"),
    siteId: idSchema,
    id: idSchema,
    alt: z.string().max(500),
  }),
  z.object({
    action: z.literal("deleteMedia"),
    siteId: idSchema,
    id: idSchema,
  }),
]);
export type Mutation = z.infer<typeof mutationSchema>;
