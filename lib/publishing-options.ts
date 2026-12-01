export type FileHost =
  | "direct"
  | "custom"
  | "drive"
  | "dropbox"
  | "onedrive"
  | "fichier"
  | "telegram"
  | "s3"
  | "r2"
  | "ftp";
export const fileHosts: Record<FileHost, string> = {
  direct: "Original address",
  custom: "My server",
  drive: "Google Drive",
  dropbox: "Dropbox",
  onedrive: "OneDrive",
  fichier: "1Fichier",
  telegram: "Telegram",
  s3: "Amazon S3",
  r2: "Cloudflare R2",
  ftp: "FTP · public HTTPS mirror",
};
export type PreserveField =
  | "title"
  | "description"
  | "category"
  | "cover"
  | "screenshots"
  | "video"
  | "downloads";
export interface ImportSettings {
  status: "draft" | "published";
  duplicates: "skip" | "update";
  category: boolean;
  developer: boolean;
  rating: boolean;
  screenshots: number;
  suffix: string;
  language: string;
  archiveVersion: boolean;
  preserve: PreserveField[];
}
export interface PublishingOptions {
  imports: ImportSettings;
  mods: ImportSettings;
  fileHost: FileHost;
  fileBases: Partial<Record<FileHost, string>>;
  shortLinks: boolean;
  showOriginal: boolean;
  recaptchaReports: boolean;
  recaptchaDownloads: boolean;
  includeModsInUpdates: boolean;
}
const importDefaults = (): ImportSettings => ({
  status: "draft",
  duplicates: "skip",
  category: true,
  developer: true,
  rating: true,
  screenshots: 6,
  suffix: "",
  language: "en",
  archiveVersion: true,
  preserve: ["downloads"],
});
export function publishingOptions(
  saved?: Partial<PublishingOptions>
): PublishingOptions {
  return {
    recaptchaReports: false,
    recaptchaDownloads: false,
    includeModsInUpdates: false,
    fileHost: "direct",
    fileBases: {},
    shortLinks: false,
    showOriginal: false,
    ...saved,
    imports: { ...importDefaults(), ...saved?.imports },
    mods: { ...importDefaults(), ...saved?.mods },
  };
}
export function httpsAddress(input: string) {
  try {
    const url = new URL(input);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !/[\\\u0000-\u001f]/.test(input)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function hostedFile(address: string, settings: PublishingOptions) {
  const raw = address.trim();
  if (httpsAddress(raw)) return httpsAddress(raw)!;
  const base = settings.fileBases[settings.fileHost];
  if (
    !base ||
    settings.fileHost === "direct" ||
    !raw ||
    /^(?:[a-z][a-z\d+.\-]*:|[/\\])|[?#\\\u0000-\u001f]/i.test(raw)
  )
    return null;
  const parts = raw.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return null;
  try {
    const root = new URL(base.replace("{file}", "file"));
    if (!httpsAddress(root.href)) return null;
    const url = base.includes("{file}")
      ? new URL(base.replace("{file}", encodeURIComponent(raw)))
      : new URL(
          parts.map(encodeURIComponent).join("/"),
          root.href.replace(/\/?$/, "/")
        );
    return url.origin === root.origin ? httpsAddress(url.href) : null;
  } catch {
    return null;
  }
}
