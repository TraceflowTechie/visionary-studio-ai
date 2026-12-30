import type { Page } from "@/modules/document";
import { canvasToBlob, renderPage } from "@/modules/rendering";

export type ImageExportOptions =
  | { format: "png"; scale: number; transparent: boolean }
  /** quality is from 0 to 1. */
  | { format: "jpg"; scale: number; quality: number };

export async function exportImage(page: Page, options: ImageExportOptions): Promise<Blob> {
  const canvas = await renderPage(page, {
    scale: options.scale,
    transparent: options.format === "png" && options.transparent,
  });
  return options.format === "png"
    ? canvasToBlob(canvas, "image/png")
    : canvasToBlob(canvas, "image/jpeg", options.quality);
}
