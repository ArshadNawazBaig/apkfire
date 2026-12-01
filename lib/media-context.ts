import { z } from "zod";

/** The caller identifies an editor location, never a provider folder path. */
export const mediaContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("library") }).strict(),
  z.object({
    kind: z.literal("theme"),
    section: z.enum(["branding", "covers", "advertisements", "content"]),
  }).strict(),
  z.object({
    kind: z.literal("entry"),
    entryId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/, "Choose a valid record ID."),
    entryType: z.enum(["post", "page"]),
    section: z.enum(["cover", "content", "screenshots", "downloads"]).optional(),
  }).strict(),
]);

export type MediaUploadContext = z.infer<typeof mediaContextSchema>;
