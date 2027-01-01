import { expect, type Locator, type Page } from "@playwright/test";
import type { DesignDocument, DesignElement } from "@/modules/document";

export async function newDesign(page: Page, preset = "Square post") {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${preset}`) }).click();
  await expect(canvas(page)).toBeVisible();
  await expect.poll(async () => (await view(page)).zoom).toBeLessThan(1);
}

export const canvas = (page: Page) => page.getByTestId("canvas");
/** A button in the panel that adds elements. */
export const tool = (page: Page, name: string) =>
  page.getByRole("complementary", { name: "Add elements" }).getByRole("button", { name, exact: true });
export const layers = (page: Page) => page.getByTestId("layer");
export const field = (page: Page, label: string) => page.getByRole("textbox", { name: label, exact: true });

export async function view(page: Page) {
  const [zoom, panX, panY] = (await canvas(page).getAttribute("data-view"))!.split(",").map(Number) as [number, number, number];
  return { zoom, panX, panY };
}

/** Screen position of a point given in page coordinates. */
export async function at(page: Page, x: number, y: number) {
  const { zoom, panX, panY } = await view(page);
  const box = (await canvas(page).boundingBox())!;
  return { x: box.x + panX + x * zoom, y: box.y + panY + y * zoom };
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

export async function setField(input: Locator, value: string) {
  await input.fill(value);
  await input.press("Enter");
}

export const saved = (page: Page) => expect(page.getByTestId("save-status")).toHaveText("Saved in this browser");

/** The design as stored in the browser, after waiting for it to be saved. */
export async function stored(page: Page): Promise<DesignDocument> {
  await saved(page);
  return page.evaluate(async () => {
    const id = location.pathname.split("/").pop()!;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("visionary-studio");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const record = await new Promise<{ data: unknown }>((resolve, reject) => {
      const request = db.transaction("documents").objectStore("documents").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return record.data as never;
  });
}
export const elements = async (page: Page): Promise<DesignElement[]> => (await stored(page)).pages[0]!.elements;

/** A PNG with a red left half and a blue right half. */
export async function testImage(page: Page, width = 200, height = 100): Promise<Buffer> {
  const base64 = await page.evaluate(([w, h]) => {
    const c = document.createElement("canvas");
    c.width = w!;
    c.height = h!;
    const context = c.getContext("2d")!;
    context.fillStyle = "#ff0000";
    context.fillRect(0, 0, w! / 2, h!);
    context.fillStyle = "#0000ff";
    context.fillRect(w! / 2, 0, w! / 2, h!);
    return c.toDataURL("image/png").split(",")[1]!;
  }, [width, height]);
  return Buffer.from(base64, "base64");
}

export const uploadImage = async (page: Page) =>
  page.getByTestId("image-input").setInputFiles({ name: "halves.png", mimeType: "image/png", buffer: await testImage(page) });

/** Decodes an image file in the browser and reads pixels from it. */
export async function pixels(page: Page, file: Buffer, type: string, points: [number, number][]) {
  return page.evaluate(
    async ({ data, type, points }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type }));
      const c = document.createElement("canvas");
      c.width = bitmap.width;
      c.height = bitmap.height;
      const context = c.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return {
        width: bitmap.width,
        height: bitmap.height,
        colors: points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]),
      };
    },
    { data: file.toString("base64"), type, points },
  );
}
