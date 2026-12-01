import { z } from "zod";
import { inlineFieldText, safeLink, validInlineRange } from "./inline-format";
import type { InlineField } from "./types";
import {
  idSchema,
  gameWebsiteLink,
  imageUrl as image,
  secureLink,
  section,
  timerSeconds,
  websiteButtonText,
} from "./field-validation";

const baseBlock = z
  .object({
    id: idSchema,
    type: z.enum([
      "paragraph",
      "heading",
      "quote",
      "list",
      "image",
      "faq",
      "game",
    ]),
    text: z.string().max(50000),
    url: image.optional(),
    alt: z.string().max(500).optional(),
    level: z.union([z.literal(2), z.literal(3)]).optional(),
    items: z.array(z.string().max(5000)).max(250).optional(),
    ordered: z.boolean().optional(),
    answer: z.string().max(50000).optional(),
    formatting: z
      .array(
        z.object({
          field: z.union([
            z.literal("text"),
            z.literal("answer"),
            z.number().int().nonnegative(),
          ]),
          from: z.number().int().nonnegative(),
          to: z.number().int().positive(),
          bold: z.boolean().optional(),
          italic: z.boolean().optional(),
          code: z.boolean().optional(),
          href: z
            .string()
            .max(2048)
            .refine(
              (value) => safeLink(value) !== null,
              "Choose a valid web link, local path, or anchor.",
            )
            .optional(),
        }),
      )
      .max(10000)
      .optional(),
    softwareType: z.enum(["game", "application"]).optional(),
    publisher: z.string().max(150).optional(),
    version: z.string().max(80).optional(),
    android: z.string().max(120).optional(),
    storeUrl: secureLink.optional(),
    liveWebsiteUrl: gameWebsiteLink.optional(),
    websiteButtonText: websiteButtonText.optional(),
    websiteRedirectDelay: timerSeconds.optional(),
    size: z.string().max(80).optional(),
    installs: z.string().max(80).optional(),
    price: z.string().max(80).optional(),
    releaseDate: z.union([z.literal(""), z.iso.date()]).optional(),
    updatedDate: z.union([z.literal(""), z.iso.date()]).optional(),
    rating: z.number().min(0).max(5).optional(),
    ratingCount: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .optional(),
    mod: z.boolean().optional(),
    news: z.string().max(50000).optional(),
    videoUrl: secureLink.optional(),
    downloadShareTitle: z.string().trim().max(250).optional(),
    downloadShareDescription: z.string().trim().max(700).optional(),
    downloads: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(120),
          url: secureLink.nonempty(),
        }),
      )
      .max(40)
      .optional(),
    screenshots: z
      .array(z.object({ url: image.nonempty(), alt: z.string().max(500) }))
      .max(30)
      .optional(),
    versions: z
      .array(
        z.object({
          version: z.string().trim().min(1).max(80),
          shareTitle: z.string().trim().max(250).optional(),
          shareDescription: z.string().trim().max(700).optional(),
          date: z.union([z.literal(""), z.iso.date()]),
          size: z.string().max(80).optional(),
          android: z.string().max(120).optional(),
          url: secureLink,
        }),
      )
      .max(100)
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.ordered !== undefined && value.type !== "list")
      ctx.addIssue({
        code: "custom",
        path: ["ordered"],
        message: "Choose list ordering on a list block.",
      });
    if (!value.formatting?.length) return;
    const byField = new Map<
      InlineField,
      { from: number; to: number; index: number }[]
    >();
    for (const [index, { field, from, to }] of value.formatting.entries()) {
      const validField =
        field === "text" ||
        (field === "answer" ? value.type === "faq" : value.type === "list");
      if (
        !validField ||
        !validInlineRange(inlineFieldText(value, field), from, to)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["formatting", index],
          message: "Formatting must select whole characters inside its field.",
        });
        continue;
      }
      const ranges = byField.get(field);
      if (ranges) ranges.push({ from, to, index });
      else byField.set(field, [{ from, to, index }]);
    }
    for (const ranges of byField.values()) {
      ranges.sort((a, b) => a.from - b.from);
      let end = 0;
      for (const range of ranges) {
        if (range.from < end) {
          ctx.addIssue({
            code: "custom",
            path: ["formatting", range.index],
            message: "Combine overlapping styles into one range.",
          });
          break;
        }
        end = range.to;
      }
    }
  });

const uniqueIds = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;
const contentBlocks = z
  .array(
    baseBlock.safeExtend({
      type: baseBlock.shape.type.exclude(["game"]),
      downloadContent: z.never().optional(),
    }),
  )
  .max(100)
  .refine(uniqueIds, "Block IDs must be unique.");

export const block = baseBlock
  .safeExtend({ downloadContent: contentBlocks.optional() })
  .refine((value) => !value.downloadContent || value.type === "game", {
    path: ["downloadContent"],
    message: "Download section content belongs to game details.",
  });

export const boxList = z
  .array(
    z.object({
      id: idSchema,
      title: z.string().trim().min(1).max(200),
      blocks: contentBlocks,
      after: z.union([section, z.literal("top"), z.literal("bottom")]),
      onDownload: z.boolean(),
      onVersion: z.boolean(),
    }),
  )
  .max(20)
  .refine(uniqueIds, "Use a unique ID per box.");
