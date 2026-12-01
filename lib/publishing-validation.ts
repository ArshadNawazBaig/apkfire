import { z } from "zod";
import { fileHosts, httpsAddress } from "./publishing-options";
import type { PublishingOptions, FileHost } from "./publishing-options";
const hosts = z.enum(Object.keys(fileHosts) as [FileHost, ...FileHost[]]);
const imported = z.object({
  status: z.enum(["draft", "published"]),
  duplicates: z.enum(["skip", "update"]),
  category: z.boolean(),
  developer: z.boolean(),
  rating: z.boolean(),
  screenshots: z.number().int().min(0).max(30),
  suffix: z
    .string()
    .max(35)
    .regex(
      /^[a-z0-9-]*$/,
      "Use lowercase letters, digits and hyphens for the suffix."
    ),
  language: z
    .string()
    .max(12)
    .regex(
      /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/,
      "Use a language code such as en or pt-BR."
    ),
  archiveVersion: z.boolean(),
  preserve: z
    .array(
      z.enum([
        "title",
        "description",
        "category",
        "cover",
        "screenshots",
        "video",
        "downloads",
      ])
    )
    .max(7),
});
export const publishingSchema = z.object({
  imports: imported,
  mods: imported,
  fileHost: hosts,
  fileBases: z.partialRecord(
    hosts,
    z
      .string()
      .max(2048)
      .refine(
        (url) => !url || Boolean(httpsAddress(url.replace("{file}", "file"))),
        "Use an HTTPS public URL."
      )
  ),
  shortLinks: z.boolean(),
  showOriginal: z.boolean(),
  recaptchaReports: z.boolean(),
  recaptchaDownloads: z.boolean(),
  includeModsInUpdates: z.boolean(),
}) satisfies z.ZodType<PublishingOptions>;
