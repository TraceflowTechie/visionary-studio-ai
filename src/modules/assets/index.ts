import { getStorage, type Asset } from "@/modules/storage";
import { inspectImage } from "./inspect";

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;
export const ACCEPTED_IMAGES = "image/png,image/jpeg,image/webp";

export class ImageRejectedError extends Error {}

/** Validates an image and returns it ready to store. Throws ImageRejectedError with a readable reason. */
export async function validateImage(file: Blob, name: string): Promise<Omit<Asset, "id" | "createdAt">> {
  const reject = (reason: string) => new ImageRejectedError(`"${name}" ${reason}`);
  if (file.size > MAX_BYTES) throw reject("is larger than 25 MB.");
  const buffer = await file.arrayBuffer();
  const info = inspectImage(buffer);
  if (!info) throw reject("is not a PNG, JPG or WEBP image.");
  if (info.width * info.height > MAX_PIXELS) throw reject("is larger than 50 megapixels.");

  const blob = new Blob([buffer], { type: info.mimeType });
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw reject("is damaged and could not be opened.");
  }
  // Use the decoded size: unlike the header, it accounts for camera rotation.
  const { width, height } = bitmap;
  bitmap.close();
  return { name: name.replace(/\.[^.]+$/, ""), mimeType: info.mimeType, width, height, blob };
}

export async function importImage(file: Blob, name: string): Promise<Asset> {
  return getStorage().assets.add(await validateImage(file, name));
}

const cache = new Map<string, Promise<ImageBitmap | null>>();

/** Decoded image for an asset, or null if this browser does not have it. */
export function loadAssetImage(assetId: string): Promise<ImageBitmap | null> {
  let image = cache.get(assetId);
  if (!image) {
    image = getStorage()
      .assets.get(assetId)
      .then((asset) => (asset ? createImageBitmap(asset.blob) : null));
    cache.set(assetId, image);
    image.then(
      (result) => result ?? cache.delete(assetId),
      () => cache.delete(assetId),
    );
  }
  return image;
}
