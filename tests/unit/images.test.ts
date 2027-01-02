import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  centredWindow, CURRENT_SCHEMA_VERSION, createDocument, createImage, createShadow, cropTo, dragCropHandle, moveCropWindow, parseDocument,
  resizePage, rotate, uncroppedBox, type ImageElement,
} from "@/modules/document";
import { applyColorMatrix, blurPixels, colorMatrix } from "@/modules/rendering/image-effects";

const page = createDocument("D", 1000, 1000).pages[0]!;
const image = (patch: Partial<ImageElement> = {}): ImageElement => ({
  ...createImage(page, { id: "a", name: "i", width: 400, height: 200 }),
  x: 100, y: 100, width: 400, height: 200,
  ...patch,
});

describe("older formats", () => {
  it("upgrades a real version 1 file", () => {
    const file = JSON.parse(readFileSync("tests/fixtures/format-v1.vsdesign", "utf8"));
    expect(file.document.schemaVersion).toBe(1);
    const result = parseDocument(file.document);
    if (!result.ok) throw new Error(result.message);
    expect(result.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.document.pages[0]!.guides).toEqual({ x: [], y: [] });
    const [picture, ...others] = result.document.pages[0]!.elements;
    expect(picture).toMatchObject({
      ...file.document.pages[0].elements[0],
      crop: { x: 0, y: 0, width: 1, height: 1 }, mask: "none", filter: "none", shadow: null,
    });
    expect(others).toEqual(
      file.document.pages[0].elements.slice(1).map((el: { type: string }) => ({
        ...el,
        shadow: null,
        groupId: null,
        ...(el.type === "text" && { gradient: null, stroke: null, strokeWidth: 0, curve: 0 }),
      })),
    );
  });
  it("upgrades a real version 2 file", () => {
    const file = JSON.parse(readFileSync("tests/fixtures/format-v2.vsdesign", "utf8"));
    expect(file.document.schemaVersion).toBe(2);
    const result = parseDocument(file.document);
    if (!result.ok) throw new Error(result.message);
    const [picture, text] = result.document.pages[0]!.elements;
    const [oldPicture, oldText] = file.document.pages[0].elements;
    expect(picture).toEqual({ ...oldPicture, groupId: null });
    expect(oldPicture).toMatchObject({ filter: "sepia", mask: "ellipse", crop: { width: 0.5 } });
    expect(text).toEqual({ ...oldText, groupId: null, gradient: null, stroke: null, strokeWidth: 0, curve: 0 });
  });
  it("rejects a crop that reaches outside the picture", () => {
    const doc = createDocument("D", 100, 100);
    const withCrop = (crop: ImageElement["crop"]) => ({ ...doc, pages: [{ ...doc.pages[0]!, elements: [image({ crop })] }] });
    expect(parseDocument(withCrop({ x: 0.5, y: 0, width: 0.5, height: 1 })).ok).toBe(true);
    expect(parseDocument(withCrop({ x: 0.6, y: 0, width: 0.5, height: 1 })).ok).toBe(false);
  });
});

describe("cropping", () => {
  const rightHalf = { x: 200, y: 0, width: 200, height: 200 };

  it("keeps the picture in place and can be reversed", () => {
    const el = image();
    const cropped = { ...el, ...cropTo(el, rightHalf) };
    expect(cropped).toMatchObject({ x: 300, y: 100, width: 200, height: 200, crop: { x: 0.5, y: 0, width: 0.5, height: 1 } });
    expect(uncroppedBox(cropped)).toMatchObject({ x: -200, width: 400, height: 200 });
    expect(cropTo(cropped, uncroppedBox(cropped))).toMatchObject({ x: 100, y: 100, width: 400, height: 200, crop: { x: 0, width: 1 } });
  });
  it("keeps what is seen on the right when flipped", () => {
    const cropped = { ...image({ flipX: true }), ...cropTo(image({ flipX: true }), rightHalf) };
    expect(cropped.crop.x).toBe(0);
    expect(uncroppedBox(cropped).x).toBe(-200);
  });
  it("keeps a rotated picture in place", () => {
    const el = image({ rotation: 30 });
    const cropped = { ...el, ...cropTo(el, rightHalf) };
    // The same point of the picture, here its centre, must be at the same place on the page.
    const centre = (e: ImageElement) => {
      const full = uncroppedBox(e);
      const offset = rotate({ x: full.x + full.width / 2 - e.width / 2, y: full.y + full.height / 2 - e.height / 2 }, e.rotation);
      return [e.x + e.width / 2 + offset.x, e.y + e.height / 2 + offset.y];
    };
    expect(centre(cropped)[0]).toBeCloseTo(centre(el)[0]!);
    expect(centre(cropped)[1]).toBeCloseTo(centre(el)[1]!);
  });
  it("keeps the window inside the picture and above the smallest size", () => {
    const full = { x: -50, y: 0, width: 400, height: 200 };
    const window = { x: 0, y: 0, width: 100, height: 100 };
    expect(dragCropHandle(window, full, "nw", -999, -999, 10)).toEqual({ x: -50, y: 0, width: 150, height: 100 });
    expect(dragCropHandle(window, full, "e", -999, 0, 10)).toEqual({ x: 0, y: 0, width: 10, height: 100 });
    expect(moveCropWindow(window, full, 999, 20)).toEqual({ x: 250, y: 20, width: 100, height: 100 });
    expect(centredWindow(full, 1)).toEqual({ x: 50, y: 0, width: 200, height: 200 });
  });
});

describe("image effects", () => {
  const none = { filter: "none", brightness: 0, contrast: 0, saturation: 0 } as const;
  const run = (effects: Partial<Parameters<typeof colorMatrix>[0]>, pixel = [200, 100, 50, 128]) => {
    const data = new Uint8ClampedArray(pixel);
    applyColorMatrix(data, colorMatrix({ ...none, ...effects }));
    return [...data];
  };
  it("changes nothing by default", () => expect(run({})).toEqual([200, 100, 50, 128]));
  it("adjusts colours and leaves opacity alone", () => {
    expect(run({ brightness: -50 })).toEqual([100, 50, 25, 128]);
    expect(run({ brightness: -100 })).toEqual([0, 0, 0, 128]);
    expect(run({ contrast: -100 }).slice(0, 3)).toEqual([128, 128, 128]);
    const [r, g, b] = run({ saturation: -100 });
    expect([g, b]).toEqual([r, r]);
    expect(run({ filter: "mono" })).toEqual(run({ saturation: -100 }));
  });
  it("applies the filter before the adjustments", () => {
    expect(run({ filter: "sepia", saturation: -100 })[0]).toBe(run({ filter: "sepia", saturation: -100 })[2]);
  });
  it("blurs evenly without darkening edges or transparency", () => {
    const flat = new Uint8ClampedArray(Array.from({ length: 36 }, () => [90, 90, 90, 255]).flat());
    blurPixels(flat, 6, 6, 2);
    expect([...new Set(flat)]).toEqual([90, 255]);
    const half = new Uint8ClampedArray(Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? [255, 0, 0, 255] : [0, 0, 0, 0])).flat());
    blurPixels(half, 8, 8, 1);
    const edge = [...half.slice(4 * 4, 4 * 4 + 4)];
    expect(edge[0]).toBeGreaterThan(245);
    expect(edge[3]).toBeGreaterThan(0);
    expect(edge[3]).toBeLessThan(255);
  });
});

it("scales shadows, borders and corners with the page", () => {
  const el = image({ strokeWidth: 4, cornerRadius: 10, shadow: { ...createShadow(page), blur: 20, offsetY: 8 } });
  expect(resizePage({ ...page, elements: [el] }, 500, 500, true).elements[0]).toMatchObject({
    strokeWidth: 2, cornerRadius: 5, shadow: { blur: 10, offsetY: 4 },
  });
});
