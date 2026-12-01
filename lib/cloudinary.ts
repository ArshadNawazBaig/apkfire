import "server-only";
import { StudioError } from "./server-config";
import {
  CloudinaryRequestError,
  signedCloudRequest,
} from "./cloudinary-transport";

async function cloudRequest(...args: Parameters<typeof signedCloudRequest>) {
  try {
    return await signedCloudRequest(...args);
  } catch (error) {
    if (error instanceof CloudinaryRequestError)
      throw new StudioError(error.status, error.message);
    throw new StudioError(502, "Cloudinary did not confirm the image request. Please try again.", { cause: error });
  }
}

export async function uploadCloudImage(publicId: string, bytes: Buffer, folder: string) {
  const image = await cloudRequest("upload", publicId, bytes, folder);
  if (
    image?.public_id !== publicId ||
    !image.secure_url?.startsWith("https://res.cloudinary.com/")
  ) {
    throw new StudioError(502, "Cloudinary returned an invalid image receipt.");
  }
  return image.secure_url;
}

export async function removeCloudImage(publicId: string) {
  const receipt = await cloudRequest("destroy", publicId);
  if (receipt?.result !== "ok" && receipt?.result !== "not found")
    throw new StudioError(502, "Cloudinary did not confirm removal. Please try deleting the image again.");
}
