import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { TextElement } from "@/modules/document";
import { at, drag, elements, field, layers, newDesign, pixels, saved, setField, stored, tool, uploadImage } from "./helpers";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const guides = (page: Page) => page.getByTestId("guide");
async function click(page: Page, x: number, y: number, options: { shift?: boolean; double?: boolean } = {}) {
  const point = await at(page, x, y);
  if (options.shift) await page.keyboard.down("Shift");
  await page.mouse[options.double ? "dblclick" : "click"](point.x, point.y);
  if (options.shift) await page.keyboard.up("Shift");
}
/** Places a rectangle by typing its position and size. */
async function box(page: Page, x: number, y: number, size = 200) {
  await tool(page, "Rectangle").click();
  for (const [label, value] of [["Width", size], ["Height", size], ["X", x], ["Y", y]] as const) {
    await setField(field(page, label), String(value));
  }
}
async function exported(page: Page, points: [number, number][]) {
  await button(page, "Download").click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("dialog").getByRole("button", { name: "Download", exact: true }).click(),
  ]);
  return (await pixels(page, await readFile(await file.path()), "image/png", points)).colors.map((c) => c.slice(0, 3));
}
/** Leaves any field first, where Ctrl+A would select the typed text. */
async function selectAll(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Control+a");
}
const positions = async (page: Page) => (await elements(page)).map((el) => [Math.round(el.x), Math.round(el.y)]);

test.beforeEach(async ({ page }) => newDesign(page));

test("groups, moves, edits inside, copies and ungroups", async ({ page }) => {
  test.slow();
  await box(page, 100, 100);
  await box(page, 400, 100);
  await box(page, 700, 700);
  await page.getByRole("button", { name: "Snap to edges and centres" }).click();
  await click(page, 200, 200);
  await click(page, 500, 200, { shift: true });
  await page.keyboard.press("Control+g");
  await expect(page.getByRole("heading", { name: "Group of 2" })).toBeVisible();
  await expect(page.getByTestId("layer-group")).toHaveCount(1);

  await page.keyboard.press("Escape");
  await drag(page, await at(page, 200, 200), await at(page, 200, 400));
  const moved = await positions(page);
  expect(moved[0]![1]).toBe(moved[1]![1]);
  expect(Math.abs(moved[0]![1]! - 300)).toBeLessThan(3);

  await click(page, 500, 400, { double: true });
  await expect(page.getByRole("heading", { name: "Shape", exact: true })).toBeVisible();
  await setField(field(page, "Y"), "350");
  await click(page, 200, 400);
  await expect(field(page, "X")).toHaveValue("100");
  await click(page, 50, 1050); // Outside the group, which leaves it.

  await click(page, 200, 400);
  await expect(page.getByRole("heading", { name: "Group of 2" })).toBeVisible();
  await page.keyboard.press("Control+d");
  await expect(layers(page)).toHaveCount(5);
  const after = await elements(page);
  expect(new Set(after.map((el) => el.groupId)).size).toBe(3);
  await page.keyboard.press("Control+Shift+g");
  await expect(page.getByTestId("layer-group")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("layer-group")).toHaveCount(2);
});

test("resizes and rotates a group as one", async ({ page }) => {
  await box(page, 200, 200);
  await box(page, 600, 200);
  await selectAll(page);
  await button(page, "Group").click();
  await drag(page, await at(page, 800, 400), await at(page, 500, 300));
  const [a, b] = await elements(page);
  expect(Math.abs(a!.width - 100)).toBeLessThan(4);
  expect(Math.abs(b!.x - 400)).toBeLessThan(4);
  expect(b!.width).toBeCloseTo(a!.width, 3);
  expect(a!.groupId).toBe(b!.groupId);

  // The handle is above the top centre. A quarter turn puts the two boxes one above the other.
  const top = await at(page, 350, 200);
  const centre = await at(page, 350, 250);
  await drag(page, { x: top.x, y: top.y - 28 }, { x: centre.x + 120, y: centre.y });
  const turned = await elements(page);
  expect(turned.map((el) => Math.round(el.rotation))).toEqual([90, 90]);
  expect(Math.abs(turned[0]!.x - turned[1]!.x)).toBeLessThan(2);
  expect(Math.abs(turned[1]!.y - turned[0]!.y - 200)).toBeLessThan(6);
});

test("aligns to the page and to each other, and spaces evenly", async ({ page }) => {
  await box(page, 100, 100, 100);
  await button(page, "Horizontal centres").click();
  expect(await positions(page)).toEqual([[490, 100]]);
  await box(page, 150, 300, 100);
  await box(page, 900, 500, 100);
  await selectAll(page);
  await button(page, "Top edges").click();
  expect(await positions(page)).toEqual([[490, 100], [150, 100], [900, 100]]);
  await button(page, "Space evenly across").click();
  expect(await positions(page)).toEqual([[525, 100], [150, 100], [900, 100]]);
  await page.getByLabel("Align to", { exact: true }).selectOption("page");
  await button(page, "Bottom edges").click();
  expect(await positions(page)).toEqual([[525, 980], [150, 980], [900, 980]]);
  await page.keyboard.press("Control+z");
  expect((await positions(page))[0]).toEqual([525, 100]);
});

test("drags guides from the rulers, snaps to them, keeps them and never exports them", async ({ page }) => {
  await button(page, "Rulers and guides").click();
  const ruler = (await page.getByTestId("ruler-y").boundingBox())!;
  await drag(page, { x: ruler.x + 10, y: ruler.y + 200 }, await at(page, 300, 500));
  await expect(guides(page)).toHaveCount(1);
  const position = (await stored(page)).pages[0]!.guides.x[0]!;
  expect(Math.abs(position - 300)).toBeLessThan(3);
  expect(await exported(page, [[position, 50]])).toEqual([[255, 255, 255]]);

  await box(page, 600, 300);
  await drag(page, await at(page, 700, 400), await at(page, 404, 400));
  expect((await positions(page))[0]![0]).toBe(position);

  await page.reload();
  await expect(guides(page)).toHaveCount(1);
  await guides(page).focus();
  await page.keyboard.press("Shift+ArrowRight");
  expect((await stored(page)).pages[0]!.guides.x).toEqual([position + 10]);
  await page.keyboard.press("Shift+R");
  await expect(guides(page)).toHaveCount(0);
});

test("moves and removes guides", async ({ page }) => {
  await button(page, "Add horizontal").click();
  expect((await stored(page)).pages[0]!.guides).toEqual({ x: [], y: [540] });
  const ruler = (await page.getByTestId("ruler-x").boundingBox())!;
  const from = await at(page, 100, 540);
  await drag(page, from, { x: from.x, y: ruler.y + 5 });
  await expect(guides(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(guides(page)).toHaveCount(1);
  await button(page, "Remove all guides").click();
  await expect(guides(page)).toHaveCount(0);
});

/** A wide, heavy word on a white page. */
async function word(page: Page, text: string) {
  await page.getByRole("button", { name: "Add a heading" }).click();
  const middle = await at(page, 540, 540);
  await page.mouse.dblclick(middle.x, middle.y);
  await page.getByRole("textbox", { name: "Edit text" }).fill(text);
  await page.keyboard.press("Escape");
  return async () => (await elements(page)).find((el) => el.type === "text") as TextElement;
}

test("colours text with an outline and a gradient", async ({ page }) => {
  const text = await word(page, "❚❚❚❚");
  await setField(field(page, "Size"), "300");
  await setField(field(page, "Colour hex code"), "#ff0000");
  const plain = await text();
  await page.getByLabel("Gradient", { exact: true }).check();
  await setField(field(page, "Second colour hex code"), "#0000ff");
  await page.getByRole("slider", { name: "Gradient angle" }).fill("0");
  await page.getByLabel("Text outline").check();
  await setField(field(page, "Outline width"), "20");
  await setField(field(page, "Outline colour hex code"), "#00ff00");
  const styled = await text();
  expect(styled).toMatchObject({
    fill: "#ff0000", gradient: { color: "#0000ff", angle: 0 }, stroke: "#00ff00", strokeWidth: 20,
    x: plain.x, y: plain.y, width: plain.width, height: plain.height,
  });
  // Along a line through the letters there is outline, and letters turning from red to blue.
  const y = Math.round(styled.y + styled.height / 2);
  const row = await exported(page, Array.from({ length: 1080 }, (_, x) => [x, y] as [number, number]));
  const inked = row.filter(([r, g, b]) => g! < 60 && r! + b! > 200 && r! + b! < 320);
  expect(row.some(([r, g, b]) => r === 0 && g === 255 && b === 0)).toBe(true);
  expect(inked.length).toBeGreaterThan(20);
  expect(inked[0]![0]).toBeGreaterThan(inked.at(-1)![0]! + 60);
});

test("curves text in English, Tamil and Hindi, and straightens it again", async ({ page }) => {
  const text = await word(page, "दीपावली वाழ்த்து Happy");
  const straight = await text();
  await page.getByRole("slider", { name: "Curve" }).fill("60");
  await page.getByRole("slider", { name: "Curve" }).blur();
  const curved = await text();
  expect(curved.curve).toBe(60);
  expect(curved.height).toBeGreaterThan(straight.height * 1.5);
  expect(curved.x + curved.width / 2).toBeCloseTo(straight.x + straight.width / 2, 1);
  await expect(field(page, "Width")).toBeDisabled();
  // The middle of an arch is empty below, and has letters at the top.
  const column = await exported(page, Array.from({ length: 200 }, (_, i) => [
    Math.round(curved.x + curved.width * (0.4 + (i % 20) / 100)), Math.round(curved.y + (curved.height * Math.floor(i / 20)) / 10),
  ] as [number, number]));
  const inked = (from: number, to: number) => column.slice(from * 20, to * 20).filter(([r]) => r! < 200).length;
  expect(inked(0, 4)).toBeGreaterThan(5);
  expect(inked(7, 10)).toBe(0);

  await button(page, "Straighten").click();
  expect((await text()).curve).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await text()).toEqual(straight);
});

test("keeps styled text exactly where plain text was", async ({ page }) => {
  const text = await word(page, "Underlined words that wrap over lines");
  await button(page, "Underline").click();
  await setField(field(page, "Letter spacing"), "4");
  const { x, y, width, height } = await text();
  const points = Array.from({ length: 3000 }, (_, i) => [Math.round(x + (width * ((i * 37) % 100)) / 100), Math.round(y + (height * (i % 91)) / 91)] as [number, number]);
  const plain = await exported(page, points);
  // A gradient between two equal colours takes the other drawing path but must look the same.
  await page.getByLabel("Gradient", { exact: true }).check();
  await setField(field(page, "Second colour hex code"), "#1c2321");
  const styled = await exported(page, points);
  const different = styled.filter((color, i) => Math.abs(color[0]! - plain[i]![0]!) > 40).length;
  expect(plain.filter(([r]) => r! < 100).length).toBeGreaterThan(100);
  expect(different).toBeLessThan(15);
});

test("opens a version 2 design file unchanged", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("import-design").setInputFiles("tests/fixtures/format-v2.vsdesign");
  await page.getByRole("link", { name: "Open Version 2 design" }).click();
  await expect(layers(page)).toHaveCount(2);
  await expect(page.getByTestId("page")).toHaveCount(2);
  await expect(page.getByTestId("ruler-x")).toBeHidden();
});

test("has no detectable accessibility problems in the new panels", async ({ page }) => {
  test.slow();
  await uploadImage(page);
  await page.getByRole("button", { name: "Add a heading" }).click();
  await selectAll(page);
  await button(page, "Group").click();
  await page.keyboard.press("Escape");
  await button(page, "Add vertical").click();
  await saved(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await layers(page).first().getByRole("button").first().click();
  await page.getByLabel("Gradient", { exact: true }).check();
  await page.getByLabel("Text outline").check();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
