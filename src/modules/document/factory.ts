import { createId } from "@/lib/id";
import {
  CURRENT_SCHEMA_VERSION,
  type DesignDocument,
  type DesignElement,
  type ImageElement,
  type LineElement,
  type Page,
  type Shadow,
  type ShapeElement,
  type ShapeKind,
  type TextElement,
} from "./schema";

export const DEFAULT_FONT = "Inter Variable";

export function createPage(width: number, height: number, background = "#ffffff"): Page {
  return { id: createId(), width, height, background, guides: { x: [], y: [] }, elements: [] };
}

export function createDocument(name: string, width: number, height: number): DesignDocument {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createId(),
    name,
    pages: [createPage(width, height)],
  };
}

const common = () => ({ id: createId(), rotation: 0, opacity: 1, locked: false, hidden: false, groupId: null, shadow: null });

function centred(page: Page, width: number, height: number) {
  return { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height };
}

/** The height is an estimate: the caller must replace it with a measured one. */
export function createText(
  page: Page,
  options: Pick<TextElement, "name" | "text"> & Partial<TextElement> & { fontSize: number },
): TextElement {
  return {
    ...common(),
    type: "text",
    ...centred(page, Math.round(page.width * 0.7), Math.round(options.fontSize * 1.25)),
    fontFamily: DEFAULT_FONT,
    fontWeight: 400,
    italic: false,
    underline: false,
    align: "center",
    lineHeight: 1.25,
    letterSpacing: 0,
    fill: "#1c2321",
    gradient: null,
    stroke: null,
    strokeWidth: 0,
    curve: 0,
    ...options,
  };
}

const SHAPE_NAMES: Record<ShapeKind, string> = {
  rectangle: "Rectangle",
  ellipse: "Ellipse",
  triangle: "Triangle",
  star: "Star",
};

export function createShape(page: Page, shape: ShapeKind): ShapeElement {
  const side = Math.max(8, Math.round(Math.min(page.width, page.height) * 0.3));
  return {
    ...common(),
    type: "shape",
    name: SHAPE_NAMES[shape],
    shape,
    ...centred(page, side, side),
    fill: "#1f7a6d",
    stroke: null,
    strokeWidth: 0,
    cornerRadius: 0,
  };
}

/** Tall enough to contain an arrowhead, and to be easy to grab. */
export const lineBoxHeight = (strokeWidth: number) => Math.max(16, strokeWidth * 4);

export function createLine(page: Page, arrow: boolean): LineElement {
  const strokeWidth = Math.max(2, Math.round(Math.min(page.width, page.height) * 0.006));
  return {
    ...common(),
    type: "line",
    name: arrow ? "Arrow" : "Line",
    ...centred(page, Math.round(page.width * 0.4), lineBoxHeight(strokeWidth)),
    stroke: "#1c2321",
    strokeWidth,
    arrowStart: false,
    arrowEnd: arrow,
  };
}

export const NO_IMAGE_EFFECTS = { filter: "none", brightness: 0, contrast: 0, saturation: 0, blur: 0 } as const;

/** A soft shadow in proportion to the page. */
export function createShadow(page: Pick<Page, "width" | "height">): Shadow {
  const unit = Math.min(page.width, page.height) / 100;
  return { color: "#000000", opacity: 0.35, blur: Math.round(unit * 2.5), offsetX: 0, offsetY: Math.round(unit) };
}

export function createImage(
  page: Page,
  asset: { id: string; name: string; width: number; height: number },
): ImageElement {
  const fit = Math.min(1, (page.width * 0.7) / asset.width, (page.height * 0.7) / asset.height);
  return {
    ...common(),
    type: "image",
    name: asset.name.slice(0, 200) || "Image",
    assetId: asset.id,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    flipX: false,
    flipY: false,
    mask: "none",
    cornerRadius: 0,
    stroke: null,
    strokeWidth: 0,
    ...NO_IMAGE_EFFECTS,
    ...centred(page, Math.max(1, asset.width * fit), Math.max(1, asset.height * fit)),
  };
}

/** Copies with new IDs. Copies of a group form a new group of their own. */
export function cloneElements(elements: DesignElement[], offset: number): DesignElement[] {
  const groups = new Map<string, string>();
  return elements.map((el) => {
    if (el.groupId && !groups.has(el.groupId)) groups.set(el.groupId, createId());
    return {
      ...el,
      id: createId(),
      groupId: el.groupId && groups.get(el.groupId)!,
      x: el.x + offset,
      y: el.y + offset,
    };
  });
}

/** A copy of a page with new IDs throughout, optionally pointing at different assets. */
export function clonePage(page: Page, assetIds: ReadonlyMap<string, string> = new Map()): Page {
  return {
    ...page,
    id: createId(),
    elements: cloneElements(page.elements, 0).map((el) =>
      el.type === "image" ? { ...el, assetId: assetIds.get(el.assetId) ?? el.assetId } : el,
    ),
  };
}

/** A copy of a design with new IDs throughout, optionally pointing at different assets. */
export function cloneDocument(
  doc: DesignDocument,
  name: string,
  assetIds: ReadonlyMap<string, string> = new Map(),
): DesignDocument {
  return {
    ...doc,
    id: createId(),
    name,
    pages: doc.pages.map((page) => clonePage(page, assetIds)),
  };
}

export function assetIdsIn(doc: DesignDocument): string[] {
  const ids = doc.pages.flatMap((page) =>
    page.elements.flatMap((el) => (el.type === "image" ? [el.assetId] : [])),
  );
  return [...new Set(ids)];
}
