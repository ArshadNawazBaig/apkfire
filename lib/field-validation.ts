import { z } from "zod";
import { gamePageAddress } from "./game-website";

export const idSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,100}$/, "Choose a valid ID.");
export const color = z
  .string()
  .regex(/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i, "Choose a valid theme color.");
export function externalUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !/[\u0000-\u001F\\]/.test(value) &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    );
  } catch {
    return false;
  }
}
export const imageUrl = z
  .string()
  .max(2048)
  .refine(
    (value) =>
      !value ||
      (/^\/[\w./%+-]+$/.test(value) &&
        !value.startsWith("//") &&
        !value.includes("..")) ||
      externalUrl(value),
    "Use a local image or a secure image URL.",
  );
export const secureLink = z
  .string()
  .max(2048)
  .refine(
    (value) => !value || (/^https:\/\//i.test(value) && externalUrl(value)),
    "Use a full HTTPS URL without account credentials.",
  );

export const websiteButtonText = z.string().trim().max(150, "Use up to 150 characters for the download button text.");
export const gameWebsiteLink = secureLink.refine(
  (value) => !value || Boolean(gamePageAddress(value)),
  "Enter the HTTPS address of the game’s webpage. Package files belong in the file list.",
);
export const timerSeconds = z.number().int().min(0).max(120);

export const section = z.enum([
  "description",
  "news",
  "screenshots",
  "video",
  "downloads",
  "versions",
  "related",
]);
