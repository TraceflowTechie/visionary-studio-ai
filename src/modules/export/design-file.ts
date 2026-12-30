import { z } from "zod";
import { validateImage } from "@/modules/assets";
import { assetIdsIn, cloneDocument, parseDocument, type DesignDocument } from "@/modules/document";
import { getStorage } from "@/modules/storage";

export const DESIGN_FILE_EXTENSION = ".vsdesign";
const FORMAT = "visionary-studio-design";
const MAX_BYTES = 500 * 1024 * 1024;

const fileSchema = z.object({
  format: z.literal(FORMAT),
  fileVersion: z.literal(1),
  /** Checked separately by parseDocument, which also upgrades older documents. */
  document: z.unknown(),
  assets: z.array(z.object({ id: z.string(), name: z.string().max(500), data: z.string() })).max(5000),
});

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function fromBase64(data: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes]);
}

/** A self-contained backup: the document and every image it uses. */
export async function createDesignFile(document: DesignDocument): Promise<Blob> {
  const assets = await Promise.all(
    assetIdsIn(document).map(async (id) => {
      const asset = await getStorage().assets.get(id);
      if (!asset) throw new Error("An image in this design is missing, so a complete backup is not possible.");
      return { id, name: asset.name, data: await toBase64(asset.blob) };
    }),
  );
  return new Blob([JSON.stringify({ format: FORMAT, fileVersion: 1, document, assets })], {
    type: "application/json",
  });
}

/** Adds a backup as a new design. Nothing is stored unless the whole file is valid. Returns the new ID. */
export async function importDesignFile(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("This file is larger than 500 MB.");
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error("This is not a Visionary Studio design file.");
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) throw new Error("This is not a Visionary Studio design file.");
  const result = parseDocument(parsed.data.document);
  if (!result.ok) throw new Error(result.message);

  const needed = assetIdsIn(result.document);
  const included = new Map(parsed.data.assets.map((asset) => [asset.id, asset]));
  const images = [];
  for (const id of needed) {
    const asset = included.get(id);
    if (!asset) throw new Error("This file is incomplete: an image is missing.");
    let blob: Blob;
    try {
      blob = fromBase64(asset.data);
    } catch {
      throw new Error("This file is damaged: an image could not be read.");
    }
    images.push({ id, image: await validateImage(blob, asset.name) });
  }

  const storage = getStorage();
  const newIds = new Map<string, string>();
  for (const { id, image } of images) newIds.set(id, (await storage.assets.add(image)).id);
  const document = cloneDocument(result.document, result.document.name, newIds);
  await storage.designs.create(document);
  return document.id;
}
