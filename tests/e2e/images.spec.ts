import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CURRENT_SCHEMA_VERSION } from "@/modules/document/schema";
import type { ImageElement } from "@/modules/document";
import { at, canvas, drag, elements, field, layers, newDesign, pixels, saved, setField, stored, uploadImage } from "./helpers";

/** A 200 x 100 image, red on the left and blue on the right, at (440, 490) on a white page. */
test.beforeEach(async ({ page }) => {
  await newDesign(page);
  await uploadImage(page);
  await expect(page.getByRole("button", { name: "Crop", exact: true })).toBeEnabled();
});
const picture = async (page: Page) => (await elements(page))[0] as ImageElement;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function exported(page: Page, points: [number, number][]) {
  await button(page, "Download").click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("dialog").getByRole("button", { name: "Download", exact: true }).click(),
  ]);
  return (await pixels(page, await readFile(await file.path()), "image/png", points)).colors.map((c) => c.slice(0, 3));
}
/** What the editor itself shows at a point on the page. */
async function onScreen(page: Page, x: number, y: number) {
  const point = await at(page, x, y);
  const shot = await page.screenshot({ scale: "css" }); // One pixel per CSS pixel on any display.
  return (await pixels(page, shot, "image/png", [[Math.round(point.x), Math.round(point.y)]])).colors[0]!.slice(0, 3);
}
const RED = [255, 0, 0];
const BLUE = [0, 0, 255];
const WHITE = [255, 255, 255];

test("crops by dragging a side, in one undo step, and can be undone by choosing the whole picture", async ({ page }) => {
  const middle = await at(page, 540, 540);
  await page.mouse.dblclick(middle.x, middle.y);
  await expect(button(page, "Finish cropping")).toBeVisible();
  await drag(page, await at(page, 440, 540), await at(page, 540, 540));
  await page.keyboard.press("Enter");
  await expect(button(page, "Crop")).toBeVisible();
  const cropped = await picture(page);
  expect(cropped.crop.x).toBeCloseTo(0.5, 1);
  expect(cropped.crop.width).toBeCloseTo(0.5, 1);
  expect(Math.abs(cropped.x - 540)).toBeLessThan(3);
  expect(cropped.height).toBeCloseTo(100, 3);
  expect(await exported(page, [[460, 540], [620, 540]])).toEqual([WHITE, BLUE]);

  await page.getByRole("button", { name: "Undo" }).click();
  expect(await picture(page)).toMatchObject({ x: 440, width: 200, crop: { x: 0, y: 0, width: 1, height: 1 } });
  await page.getByRole("button", { name: "Redo" }).click();
  await button(page, "Crop").click();
  await button(page, "Whole picture").click();
  await button(page, "Finish cropping").click();
  const whole = await picture(page);
  expect(whole.width).toBeCloseTo(200, 3);
  expect(whole.x).toBeCloseTo(440, 3);
});

test("crops to a shape and moves the picture within it", async ({ page }) => {
  await button(page, "Crop").click();
  await button(page, "1:1").click();
  expect(await picture(page)).toMatchObject({ x: 490, y: 490, width: 100, height: 100 });
  await drag(page, await at(page, 540, 540), await at(page, 800, 540));
  expect((await picture(page)).crop).toMatchObject({ x: 0.5, width: 0.5 });
  await page.keyboard.press("Escape");
  await expect(button(page, "Crop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Resize page" })).toBeVisible();
});

test("flips the picture", async ({ page }) => {
  await button(page, "Flip horizontally").click();
  await button(page, "Flip vertically").click();
  expect(await picture(page)).toMatchObject({ flipX: true, flipY: true });
  expect(await exported(page, [[460, 540], [620, 540]])).toEqual([BLUE, RED]);
});

test("masks, rounds and borders the picture, on screen and in the export", async ({ page }) => {
  test.slow(); // Ten downloads.
  const corner: [number, number] = [443, 493];
  expect(await exported(page, [corner])).toEqual([RED]);
  for (const name of ["Ellipse", "Arch", "Hexagon", "Triangle", "Star", "Heart"]) {
    await page.getByRole("group", { name: "Frame shape" }).getByRole("button", { name }).click();
    expect(await exported(page, [corner, [535, 530]]), name).toEqual([WHITE, RED]);
  }
  expect(await onScreen(page, 535, 530)).toEqual(RED);
  await page.getByRole("group", { name: "Frame shape" }).getByRole("button", { name: "Rectangle" }).click();
  await setField(field(page, "Corner radius"), "40");
  expect(await exported(page, [corner])).toEqual([WHITE]);
  await setField(field(page, "Corner radius"), "0");
  await page.getByLabel("Border", { exact: true }).check();
  await setField(field(page, "Border colour hex code"), "#00ff00");
  await setField(field(page, "Border width"), "10");
  expect(await exported(page, [[437, 540], [460, 540]])).toEqual([[0, 255, 0], RED]);
});

test("applies filters and adjustments the same on screen and in the export", async ({ page }) => {
  await page.getByRole("button", { name: "Mono" }).click();
  await page.getByRole("slider", { name: "Brightness" }).fill("-50");
  expect(await picture(page)).toMatchObject({ filter: "mono", brightness: -50 });
  await page.getByRole("slider", { name: "Brightness" }).blur();
  const [grey] = await exported(page, [[460, 540]]);
  expect(grey).toEqual([27, 27, 27]); // Half of red's brightness, 54.
  for (const channel of await onScreen(page, 460, 540)) expect(Math.abs(channel - 27)).toBeLessThan(3);

  await page.getByRole("button", { name: "Reset filters and adjustments" }).click();
  await page.getByRole("slider", { name: "Blur" }).fill("100");
  const [far, mixed] = await exported(page, [[450, 540], [540, 540]]);
  expect(far).toEqual(RED);
  expect(mixed![0]).toBeGreaterThan(60);
  expect(mixed![2]).toBeGreaterThan(60);
});

test("adds a shadow to any element", async ({ page }) => {
  await page.getByLabel("Show shadow").check();
  await setField(field(page, "Softness"), "0");
  await setField(field(page, "Across"), "30");
  await setField(field(page, "Down"), "0");
  await page.getByRole("slider", { name: "Shadow strength" }).fill("100");
  expect(await exported(page, [[655, 540], [690, 540]])).toEqual([[0, 0, 0], WHITE]);
  await page.getByRole("group", { name: "Frame shape" }).getByRole("button", { name: "Ellipse" }).click();
  expect(await exported(page, [[655, 540], [660, 495]])).toEqual([[0, 0, 0], WHITE]);

  await page.getByRole("button", { name: "Add a heading" }).click();
  await page.getByLabel("Show shadow").check();
  expect((await elements(page))[1]!.shadow).toMatchObject({ color: "#000000", opacity: 0.35 });
  await page.getByLabel("Show shadow").uncheck();
  expect((await elements(page))[1]!.shadow).toBeNull();
});

test("leaves locked pictures alone", async ({ page }) => {
  await page.getByRole("button", { name: "Lock halves" }).click();
  await expect(button(page, "Crop")).toBeDisabled();
  const middle = await at(page, 540, 540);
  await page.mouse.dblclick(middle.x, middle.y);
  await expect(button(page, "Finish cropping")).toBeHidden();
});

test("opens a version 1 design file and saves it in the new format", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("import-design").setInputFiles("tests/fixtures/format-v1.vsdesign");
  await page.getByRole("link", { name: "Open Phase 1 design" }).click();
  await expect(canvas(page)).toBeVisible();
  await expect(layers(page)).toHaveCount(4);
  await expect(page.getByTestId("page")).toHaveCount(2);
  await saved(page);
  expect((await stored(page)).schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  expect(await exported(page, [[450, 500], [1000, 100]])).toEqual([RED, [0, 255, 0]]);
});

test("has no detectable accessibility problems in the image panels", async ({ page }) => {
  test.slow();
  await page.getByLabel("Show shadow").check();
  await page.getByLabel("Border", { exact: true }).check();
  await button(page, "Crop").click();
  await saved(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
