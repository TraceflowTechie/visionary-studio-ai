import { clamp } from "@/lib/utils";
import { rotate, type Box } from "./geometry";
import type { ImageElement } from "./schema";

export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const CROP_HANDLES: CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The part of the picture that shows, as it appears on screen (after flipping). */
function shownCrop(el: ImageElement) {
  const { x, y, width, height } = el.crop;
  return { x: el.flipX ? 1 - x - width : x, y: el.flipY ? 1 - y - height : y, width, height };
}

/** Where the whole, uncropped picture would be, relative to the element's top-left corner before rotation. */
export function uncroppedBox(el: ImageElement): Box {
  const crop = shownCrop(el);
  const width = el.width / crop.width;
  const height = el.height / crop.height;
  return { x: -crop.x * width, y: -crop.y * height, width, height };
}

/** Crops to a window given in the same coordinates as uncroppedBox. The picture itself stays in place. */
export function cropTo(el: ImageElement, window: Box): Pick<ImageElement, "crop" | "x" | "y" | "width" | "height"> {
  const full = uncroppedBox(el);
  const width = clamp(window.width / full.width, 0, 1);
  const height = clamp(window.height / full.height, 0, 1);
  const x = clamp((window.x - full.x) / full.width, 0, 1 - width);
  const y = clamp((window.y - full.y) / full.height, 0, 1 - height);
  const shift = rotate(
    { x: window.x + (window.width - el.width) / 2, y: window.y + (window.height - el.height) / 2 },
    el.rotation,
  );
  return {
    crop: { x: el.flipX ? 1 - x - width : x, y: el.flipY ? 1 - y - height : y, width, height },
    x: el.x + el.width / 2 + shift.x - window.width / 2,
    y: el.y + el.height / 2 + shift.y - window.height / 2,
    width: window.width,
    height: window.height,
  };
}

/** Moves one side or corner of the crop window, keeping it inside the picture and no smaller than `min`. */
export function dragCropHandle(window: Box, full: Box, handle: CropHandle, dx: number, dy: number, min: number): Box {
  let left = window.x;
  let top = window.y;
  let right = window.x + window.width;
  let bottom = window.y + window.height;
  const minWidth = Math.min(min, window.width);
  const minHeight = Math.min(min, window.height);
  if (handle.includes("w")) left = clamp(left + dx, full.x, right - minWidth);
  if (handle.includes("e")) right = clamp(right + dx, left + minWidth, full.x + full.width);
  if (handle.includes("n")) top = clamp(top + dy, full.y, bottom - minHeight);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + minHeight, full.y + full.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export const moveCropWindow = (window: Box, full: Box, dx: number, dy: number): Box => ({
  ...window,
  x: clamp(window.x + dx, full.x, full.x + full.width - window.width),
  y: clamp(window.y + dy, full.y, full.y + full.height - window.height),
});

/** The largest window of a given shape (width / height) around the middle of the picture. */
export function centredWindow(full: Box, ratio: number): Box {
  const width = Math.min(full.width, full.height * ratio);
  const height = width / ratio;
  return { x: full.x + (full.width - width) / 2, y: full.y + (full.height - height) / 2, width, height };
}
