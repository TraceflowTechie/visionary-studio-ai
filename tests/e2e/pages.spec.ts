import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { elements, field, layers, newDesign, pixels, saved, setField, stored, view } from "./helpers";

const pages = (page: Page) => page.getByTestId("page");
const backgrounds = async (page: Page) => (await stored(page)).pages.map((p) => p.background);
const act = async (page: Page, number: number, item: string) => {
  await page.getByRole("button", { name: `Actions for page ${number}`, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
};
const go = (page: Page, number: number) => page.getByRole("button", { name: `Page ${number}`, exact: true }).click();

/** Three pages: red, green and blue, with blue on screen. */
async function threePages(page: Page) {
  await newDesign(page);
  for (const [i, color] of ["#ff0000", "#00ff00", "#0000ff"].entries()) {
    if (i > 0) await page.getByRole("button", { name: "Add page" }).click();
    await setField(field(page, "Background colour hex code"), color);
  }
  await expect(pages(page)).toHaveCount(3);
}

test("reorders pages by dragging", async ({ page }) => {
  await threePages(page);
  expect(await backgrounds(page)).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
  await pages(page).nth(2).dragTo(pages(page).nth(0));
  await expect.poll(() => backgrounds(page)).toEqual(["#0000ff", "#ff0000", "#00ff00"]);
});

// Separate from the dragging test: Playwright's WebKit loses the first pointerdown after any drag.
test("moves, duplicates and deletes pages from the menu, with undo", async ({ page }) => {
  await threePages(page);
  await act(page, 3, "Move earlier");
  await expect.poll(() => backgrounds(page)).toEqual(["#ff0000", "#0000ff", "#00ff00"]);
  await act(page, 1, "Duplicate page");
  await expect.poll(() => backgrounds(page)).toEqual(["#ff0000", "#ff0000", "#0000ff", "#00ff00"]);
  await expect(page.getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "page");
  await act(page, 2, "Delete page");
  await act(page, 2, "Delete page");
  await expect.poll(() => backgrounds(page)).toEqual(["#ff0000", "#00ff00"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => backgrounds(page)).toEqual(["#ff0000", "#0000ff", "#00ff00"]);
});

test("keeps the last page", async ({ page }) => {
  await newDesign(page);
  await page.getByRole("button", { name: "Actions for page 1" }).click();
  await expect(page.getByRole("menuitem", { name: "Delete page" })).toBeDisabled();
});

test("edits each page separately and reopens them all", async ({ page }) => {
  await threePages(page);
  await page.getByRole("button", { name: "Star", exact: true }).click();
  await expect(layers(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("PageUp");
  await expect(layers(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Ellipse", exact: true }).click();
  await go(page, 3);
  await expect(layers(page)).toHaveText(["Star"]);
  const before = await stored(page);
  expect(before.pages.map((p) => p.elements.length)).toEqual([0, 1, 1]);
  await page.reload();
  await expect(pages(page)).toHaveCount(3);
  expect(await stored(page)).toEqual(before);
  await page.getByRole("button", { name: "Back to your designs" }).click();
  await expect(page.getByTestId("design")).toContainText("3 pages");
});

test("draws a preview of each page", async ({ page }) => {
  await threePages(page);
  const colour = (n: number) =>
    pages(page).nth(n).locator("canvas").evaluate((c: HTMLCanvasElement) => [...c.getContext("2d")!.getImageData(5, 5, 1, 1).data]);
  await expect.poll(() => colour(0)).toEqual([255, 0, 0, 255]);
  await expect.poll(() => colour(2)).toEqual([0, 0, 255, 255]);
});

test("resizes one page or all, scaling the content", async ({ page }) => {
  await threePages(page);
  await page.getByRole("button", { name: "Rectangle", exact: true }).click(); // 324 x 324 at 378, 378
  await page.keyboard.press("Escape");
  const before = await view(page);
  await page.getByRole("button", { name: "Resize page" }).click();
  await page.getByLabel("Width (px)").fill("5");
  await expect(page.getByRole("button", { name: "Resize", exact: true })).toBeDisabled();
  await page.getByLabel("Size", { exact: true }).selectOption({ label: "Story or status, 1080 × 1920" });
  await page.getByRole("button", { name: "Resize", exact: true }).click();
  expect((await stored(page)).pages.map((p) => p.height)).toEqual([1080, 1080, 1920]);
  expect((await stored(page)).pages[2]!.elements[0]).toMatchObject({ x: 378, y: 798, width: 324 });
  expect((await view(page)).zoom).toBeLessThan(before.zoom);

  await page.getByRole("button", { name: "Resize page" }).click();
  await page.getByLabel("Width (px)").fill("540");
  await page.getByLabel("Height (px)").fill("960");
  await page.getByLabel("Resize all 3 pages").check();
  await page.getByRole("button", { name: "Resize", exact: true }).click();
  expect((await stored(page)).pages.map((p) => [p.width, p.height])).toEqual([[540, 960], [540, 960], [540, 960]]);
  expect((await stored(page)).pages[2]!.elements[0]).toMatchObject({ x: 189, y: 399, width: 162 });
  await page.getByRole("button", { name: "Undo" }).click();
  expect((await stored(page)).pages.map((p) => p.height)).toEqual([1080, 1080, 1920]);
});

test("downloads the page being edited", async ({ page }) => {
  await threePages(page);
  await go(page, 2);
  await page.getByRole("button", { name: "Download" }).click();
  await expect(page.getByText("Downloads page 2 of 3")).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("dialog").getByRole("button", { name: "Download", exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("Square post - page 2.png");
  const result = await pixels(page, await readFile(await file.path()), "image/png", [[10, 10]]);
  expect(result.colors[0]).toEqual([0, 255, 0, 255]);
});

test("opens a design saved by version 0.1.0", async ({ page }) => {
  await newDesign(page);
  await page.getByRole("button", { name: "Star", exact: true }).click();
  await saved(page);
  // Version 0.1.0 did not record a page count.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open("visionary-studio");
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction("designs", "readwrite");
    const all = tx.objectStore("designs").getAll();
    all.onsuccess = () => {
      for (const { pageCount, ...old } of all.result) {
        if (pageCount) tx.objectStore("designs").put(old);
      }
    };
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
  expect(await elements(page)).toHaveLength(1);
  await page.goto("/");
  await expect(page.getByTestId("design")).not.toContainText("pages");
});
