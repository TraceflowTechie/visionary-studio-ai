import Konva from "konva";
import { loadAssetImage } from "@/modules/assets";
import type { Page } from "@/modules/document";
import { describeElement, groupConfig, type NodeDescription } from "./describe";
import { loadFonts } from "./fonts";

/** Limits shared by current desktop browsers. Beyond them a canvas silently comes out blank. */
const MAX_SIDE = 16_384;
const MAX_AREA = 268_435_456;

export function outputSize(page: Pick<Page, "width" | "height">, scale: number) {
  const width = Math.max(1, Math.round(page.width * scale));
  const height = Math.max(1, Math.round(page.height * scale));
  return { width, height, supported: width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_AREA };
}

function createNode({ kind, config }: NodeDescription): Konva.Shape {
  switch (kind) {
    case "Rect":
      return new Konva.Rect(config);
    case "Ellipse":
      return new Konva.Ellipse(config as unknown as Konva.EllipseConfig);
    case "Line":
      return new Konva.Line(config);
    case "Arrow":
      return new Konva.Arrow(config as unknown as Konva.ArrowConfig);
    case "Text":
      return new Konva.Text(config);
    case "Image":
      return new Konva.Image(config as unknown as Konva.ImageConfig);
  }
}

export interface RenderOptions {
  scale: number;
  transparent?: boolean;
  /** What to do when an image is not in this browser. "placeholder" is for thumbnails only. */
  missingImages?: "error" | "placeholder";
}

/** Draws a page at the given scale, independently of the editor. */
export async function renderPage(
  page: Page,
  { scale, transparent = false, missingImages = "error" }: RenderOptions,
): Promise<HTMLCanvasElement> {
  const size = outputSize(page, scale);
  if (!size.supported) throw new Error("This size is too large for the browser to export.");

  const visible = page.elements.filter((el) => !el.hidden);
  await loadFonts(visible);
  const images = await Promise.all(
    visible.map((el) => (el.type === "image" ? loadAssetImage(el.assetId) : null)),
  );

  const root = new Konva.Group();
  if (!transparent) {
    root.add(new Konva.Rect({ width: page.width, height: page.height, fill: page.background }));
  }
  visible.forEach((el, i) => {
    const image = images[i] ?? null;
    if (el.type === "image" && !image && missingImages === "error") {
      throw new Error(`The image "${el.name}" is missing from this browser.`);
    }
    const group = new Konva.Group(groupConfig(el));
    group.add(createNode(describeElement(el, image)));
    root.add(group);
  });

  // Draw at the exact output size; Konva's own export can be a pixel off for fractional scales.
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser could not create the image.");
  const drawn = root.toCanvas({ x: 0, y: 0, width: page.width, height: page.height, pixelRatio: scale });
  context.drawImage(drawn, 0, 0);
  root.destroy();
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not create the image."))),
      type,
      quality,
    );
  });
}

export async function renderThumbnail(page: Page): Promise<Blob> {
  const scale = Math.min(1, 480 / Math.max(page.width, page.height));
  return canvasToBlob(await renderPage(page, { scale, missingImages: "placeholder" }), "image/png");
}
