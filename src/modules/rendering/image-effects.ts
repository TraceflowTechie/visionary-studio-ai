import type { ImageElement, ImageFilter } from "@/modules/document";

type Effects = Pick<ImageElement, "filter" | "brightness" | "contrast" | "saturation" | "blur">;

/** Row-major 3 x 4: each output channel is a mix of red, green and blue plus an offset from 0 to 255. */
export type ColorMatrix = readonly number[];

const IDENTITY: ColorMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function saturate(amount: number): ColorMatrix {
  const [r, g, b] = [0.2126 * (1 - amount), 0.7152 * (1 - amount), 0.0722 * (1 - amount)];
  return [r + amount, g, b, 0, r, g + amount, b, 0, r, g, b + amount, 0];
}
function contrast(amount: number): ColorMatrix {
  const offset = 127.5 * (1 - amount);
  return [amount, 0, 0, offset, 0, amount, 0, offset, 0, 0, amount, offset];
}
const scale = (r: number, g: number, b: number): ColorMatrix => [r, 0, 0, 0, 0, g, 0, 0, 0, 0, b, 0];

/** The result of applying `first`, then `second`. */
function combine(first: ColorMatrix, second: ColorMatrix): ColorMatrix {
  const out: number[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      let value = col === 3 ? second[row * 4 + 3]! : 0;
      for (let k = 0; k < 3; k++) value += second[row * 4 + k]! * first[k * 4 + col]!;
      out.push(value);
    }
  }
  return out;
}

const FILTERS: Record<ImageFilter, ColorMatrix> = {
  none: IDENTITY,
  mono: saturate(0),
  noir: combine(saturate(0), contrast(1.5)),
  sepia: [0.393, 0.769, 0.189, 0, 0.349, 0.686, 0.168, 0, 0.272, 0.534, 0.131, 0],
  warm: scale(1.1, 1.02, 0.86),
  cool: scale(0.88, 1, 1.12),
  vivid: combine(saturate(1.45), contrast(1.12)),
  faded: combine(saturate(0.7), [0.8, 0, 0, 42, 0, 0.8, 0, 42, 0, 0, 0.8, 42]),
};

export function colorMatrix(effects: Omit<Effects, "blur">): ColorMatrix {
  const light = 1 + effects.brightness / 100;
  return [scale(light, light, light), contrast(1 + effects.contrast / 100), saturate(1 + effects.saturation / 100)].reduce(
    combine,
    FILTERS[effects.filter],
  );
}

export function applyColorMatrix(data: Uint8ClampedArray, m: ColorMatrix) {
  const [a, b, c, d, e, f, g, h, i, j, k, l] = m as [
    number, number, number, number, number, number, number, number, number, number, number, number,
  ];
  for (let p = 0; p < data.length; p += 4) {
    const red = data[p]!;
    const green = data[p + 1]!;
    const blue = data[p + 2]!;
    data[p] = a * red + b * green + c * blue + d;
    data[p + 1] = e * red + f * green + g * blue + h;
    data[p + 2] = i * red + j * green + k * blue + l;
  }
}

/** Averages along lines of pixels with a sliding window. Edge pixels are repeated, so edges stay solid. */
function boxBlur(
  from: Uint8ClampedArray, to: Uint8ClampedArray, channels: number,
  lines: number, length: number, lineStep: number, step: number, radius: number,
) {
  const share = 1 / (radius * 2 + 1);
  const end = (length - 1) * step;
  const reach = radius * step;
  for (let line = 0; line < lines; line++) {
    for (let channel = 0; channel < channels; channel++) {
      const start = line * lineStep + channel;
      let sum = from[start]! * (radius + 1);
      for (let i = 1; i <= radius; i++) sum += from[start + Math.min(end, i * step)]!;
      for (let at = 0; at <= end; at += step) {
        to[start + at] = sum * share;
        const entering = at + reach + step;
        const leaving = at - reach;
        sum += from[start + (entering > end ? end : entering)]! - from[start + (leaving < 0 ? 0 : leaving)]!;
      }
    }
  }
}

/**
 * Three box blurs are visually the same as a Gaussian blur. Written by hand because Safari has no
 * canvas filter. The passes may differ by a pixel, which allows steps of a third of a pixel.
 */
export function blurPixels(data: Uint8ClampedArray, width: number, height: number, radius: number) {
  const total = Math.round(radius * 3);
  if (total < 1) return;
  // Weight colours by opacity while blurring, so transparent pixels do not darken their neighbours.
  let opaque = true;
  for (let p = 0; p < data.length; p += 4) {
    const alpha = data[p + 3]! / 255;
    if (alpha === 1) continue;
    opaque = false;
    for (let c = 0; c < 3; c++) data[p + c] = data[p + c]! * alpha;
  }
  const channels = opaque ? 3 : 4;
  const other = new Uint8ClampedArray(data);
  for (let pass = 0; pass < 3; pass++) {
    const size = Math.floor((total + pass) / 3);
    if (size === 0) continue;
    boxBlur(data, other, channels, height, width, width * 4, 4, size);
    boxBlur(other, data, channels, width, height, 4, width * 4, size);
  }
  if (opaque) return;
  for (let p = 0; p < data.length; p += 4) {
    const alpha = data[p + 3]! / 255;
    if (alpha === 1 || alpha === 0) continue;
    for (let c = 0; c < 3; c++) data[p + c] = data[p + c]! / alpha;
  }
}

export const hasEffects = (el: Effects) =>
  el.filter !== "none" || el.brightness !== 0 || el.contrast !== 0 || el.saturation !== 0 || el.blur !== 0;

/** Radius as a share of the original's shorter side, so neither scaling nor cropping changes the look. */
const BLUR_AT_100 = 0.06;
/** Enough precision for a strong blur, which is then drawn enlarged. */
const BLUR_WORKING_RADIUS = 3;

/**
 * Longest sides, in pixels, at which whole pictures are kept ready. Redrawing a large photo from
 * the original, or reading its pixels back, for every small change would make editing stutter.
 */
const SIZES = [150, 500, 1200, 2000];
const LARGEST = 2000;
const ON_SCREEN = 1200;
/** Limits the memory used by finished pictures to about 32 MB for each image. */
const RESULT_PIXELS_KEPT = 8_000_000;

interface Prepared {
  copies: Map<number, HTMLCanvasElement>;
  pixels: { size: number; data: ImageData } | null;
  results: Map<string, HTMLCanvasElement>;
}
const prepared = new WeakMap<ImageBitmap, Prepared>();
function preparedFor(image: ImageBitmap): Prepared {
  let entry = prepared.get(image);
  if (!entry) prepared.set(image, (entry = { copies: new Map(), pixels: null, results: new Map() }));
  return entry;
}

function drawWhole(image: ImageBitmap, size: number, settings?: CanvasRenderingContext2DSettings) {
  const scale = size / Math.max(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d", settings);
  if (!context) throw new Error("The browser could not process this image.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

function readPixels(image: ImageBitmap, size: number): ImageData {
  const entry = preparedFor(image);
  if (entry.pixels?.size !== size) {
    const { canvas, context } = drawWhole(image, size, { willReadFrequently: true });
    const data = context.getImageData(0, 0, canvas.width, canvas.height);
    // Full-size pixels are only needed for a single export.
    if (size > LARGEST) return data;
    entry.pixels = { size, data };
  }
  const { data } = entry.pixels!;
  return new ImageData(new Uint8ClampedArray(data.data), data.width, data.height);
}

/** The smallest ready size with enough detail, or the exact size when an export needs more than those have. */
function sizeFor(image: ImageBitmap, crop: ImageElement["crop"], outputWidth?: number): number {
  const longest = Math.max(image.width, image.height);
  const wanted = outputWidth
    ? (outputWidth / (crop.width * image.width)) * longest
    : Math.min(LARGEST, (ON_SCREEN * longest) / Math.max(crop.width * image.width, crop.height * image.height));
  return Math.min(longest, SIZES.find((size) => size >= wanted) ?? Math.ceil(wanted));
}

function applyEffects(image: ImageBitmap, el: Effects, wantedSize: number): HTMLCanvasElement {
  const radiusAt = (size: number) =>
    ((el.blur / 100) * BLUR_AT_100 * Math.min(image.width, image.height) * size) / Math.max(image.width, image.height);
  // A strong blur hides fine detail, so a smaller picture is much faster and looks the same.
  const size = SIZES.find((s) => s < wantedSize && radiusAt(s) >= BLUR_WORKING_RADIUS) ?? wantedSize;

  const { results } = preparedFor(image);
  const key = [size, el.filter, el.brightness, el.contrast, el.saturation, el.blur].join();
  const ready = results.get(key);
  if (ready) return ready;

  const pixels = readPixels(image, size);
  applyColorMatrix(pixels.data, colorMatrix(el));
  blurPixels(pixels.data, pixels.width, pixels.height, radiusAt(size));
  const canvas = document.createElement("canvas");
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas.getContext("2d")?.putImageData(pixels, 0, 0);
  if (size <= LARGEST) {
    results.set(key, canvas);
    let kept = 0;
    for (const result of results.values()) kept += result.width * result.height;
    for (const [oldest, result] of results) {
      if (kept <= RESULT_PIXELS_KEPT) break;
      results.delete(oldest);
      kept -= result.width * result.height;
    }
  }
  return canvas;
}

/**
 * What to pass to drawImage for the visible part of a picture, with its effects applied.
 * `outputWidth` is how many pixels wide it will be drawn; leave it out for the editor's canvas.
 */
export function pictureSource(image: ImageBitmap, el: Effects & Pick<ImageElement, "crop">, outputWidth?: number) {
  const { crop } = el;
  const size = sizeFor(image, crop, outputWidth);
  let source: ImageBitmap | HTMLCanvasElement = image;
  if (hasEffects(el)) source = applyEffects(image, el, size);
  else if (size <= LARGEST && size < Math.max(image.width, image.height)) {
    const { copies } = preparedFor(image);
    source = copies.get(size) ?? drawWhole(image, size).canvas;
    copies.set(size, source);
  }
  return {
    source,
    x: crop.x * source.width,
    y: crop.y * source.height,
    width: Math.max(1, crop.width * source.width),
    height: Math.max(1, crop.height * source.height),
  };
}
