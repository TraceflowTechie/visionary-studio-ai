import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { canvas, field, layers, newDesign, pixels, setField, stored, uploadImage } from "./helpers";

async function download(page: Page, options: () => Promise<unknown>) {
  await page.getByRole("button", { name: "Download" }).click();
  const dialog = page.getByRole("dialog");
  await options();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download", exact: true }).click(),
  ]);
  return { name: file.suggestedFilename(), data: await readFile(await file.path()) };
}

/** Green page, with a red and blue image 200 x 100 at (440, 490) and a yellow square at (0, 0). */
async function build(page: Page) {
  await newDesign(page);
  await setField(field(page, "Background colour hex code"), "#00ff00");
  await uploadImage(page);
  await expect(layers(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await setField(field(page, "Fill colour hex code"), "#ffff00");
  await setField(field(page, "X"), "0");
  await setField(field(page, "Y"), "0");
}
const POINTS: [number, number][] = [[1000, 1000], [450, 500], [630, 580], [100, 100]];
const scaled = (n: number) => POINTS.map(([x, y]) => [x * n, y * n] as [number, number]);

test("exports PNG at 1x, 2x and 3x with matching content", async ({ page }) => {
  await build(page);
  for (const scale of [1, 2, 3]) {
    const file = await download(page, () => page.getByRole("radio", { name: `${scale}x` }).check());
    expect(file.name).toBe("Square post.png");
    expect(await pixels(page, file.data, "image/png", scaled(scale))).toEqual({
      width: 1080 * scale,
      height: 1080 * scale,
      colors: [[0, 255, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255]],
    });
  }
});

test("exports a transparent PNG", async ({ page }) => {
  await build(page);
  const file = await download(page, () => page.getByLabel("Transparent background").check());
  const { colors } = await pixels(page, file.data, "image/png", POINTS);
  expect(colors[0]![3]).toBe(0);
  expect(colors[1]).toEqual([255, 0, 0, 255]);
});

test("exports JPG with adjustable quality", async ({ page }) => {
  await build(page);
  const jpg = (quality: string) =>
    download(page, async () => {
      await page.getByLabel("File type").selectOption("jpg");
      await page.getByRole("slider", { name: "Quality" }).fill(quality);
    });
  const high = await jpg("100");
  const low = await jpg("10");
  expect(high.name).toBe("Square post.jpg");
  expect(low.data.length).toBeLessThan(high.data.length);
  const result = await pixels(page, high.data, "image/jpeg", POINTS);
  expect(result).toMatchObject({ width: 1080, height: 1080 });
  [[0, 255, 0], [255, 0, 0], [0, 0, 255], [255, 255, 0]].forEach((want, i) =>
    want.forEach((channel, c) => expect(Math.abs(result.colors[i]![c]! - channel)).toBeLessThan(12)),
  );
});

test("backs up a design and imports it as a new one", async ({ page }) => {
  await build(page);
  const original = await stored(page);
  const file = await download(page, () => page.getByLabel("File type").selectOption("design"));
  expect(file.name).toBe("Square post.vsdesign");

  await page.goto("/");
  await page.getByTestId("import-design").setInputFiles({ name: file.name, mimeType: "application/json", buffer: file.data });
  await expect(page.getByTestId("design")).toHaveCount(2);
  await page.getByRole("link", { name: "Open Square post" }).first().click();
  await expect(canvas(page)).toBeVisible();
  const copy = await stored(page);
  expect(copy.id).not.toBe(original.id);
  const plain = (doc: typeof copy) => doc.pages[0]!.elements.map((el) => ({ ...el, id: "", assetId: "" }));
  expect(plain(copy)).toEqual(plain(original));

  await page.goto("/");
  await page.getByTestId("import-design").setInputFiles({ name: "bad.vsdesign", mimeType: "", buffer: Buffer.from("{}") });
  await expect(page.getByText("This is not a Visionary Studio design file.")).toBeVisible();
  await expect(page.getByTestId("design")).toHaveCount(2);
});
