import { createHash } from "node:crypto";

// Shared by the Next.js server and the offline workspace importer.
export class CloudinaryRequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function config() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const key = process.env.CLOUDINARY_API_KEY?.trim();
  const secret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloud || !/^[a-z\d_-]+$/i.test(cloud) || !key || !secret) {
    throw new CloudinaryRequestError(
      503,
      "Configure the Cloudinary cloud name, API key and API secret to upload images in connected mode.",
    );
  }
  return { cloud, key, secret };
}

export async function signedCloudRequest(
  action: "upload" | "destroy",
  publicId: string,
  file?: Buffer,
) {
  const { cloud, key, secret } = config();
  const parameters: Record<string, string> = {
    public_id: publicId,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  if (action === "upload") parameters.overwrite = "false";
  if (action === "destroy") parameters.invalidate = "true";
  const signed = Object.keys(parameters)
    .sort()
    .map((k) => k + "=" + parameters[k])
    .join("&");
  const form = new FormData();
  for (const [name, value] of Object.entries(parameters)) form.set(name, value);
  form.set(
    "signature",
    createHash("sha256")
      .update(signed + secret)
      .digest("hex"),
  );
  form.set("api_key", key);
  if (file)
    form.set(
      "file",
      new Blob([new Uint8Array(file)], { type: "image/webp" }),
      "image.webp",
    );
  const result = await fetch(
    `https://api.cloudinary.com/v1_1/${cloud}/image/${action}`,
    {
      method: "POST",
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!result.ok)
    throw new CloudinaryRequestError(
      502,
      "Cloudinary could not complete the image request. Check the image storage configuration.",
    );
  return result.json() as Promise<{
    secure_url?: string;
    public_id?: string;
    result?: string;
    existing?: boolean;
  }>;
}
