import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { canvas, field, newDesign, saved, setField, stored } from "./helpers";

const designs = (page: Page) => page.getByTestId("design");
const act = async (page: Page, design: string, item: string) => {
  await page.getByRole("button", { name: `Actions for ${design}`, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
};
const goBack = async (page: Page) => {
  await page.getByRole("button", { name: "Back to your designs" }).click();
  await expect(page.getByRole("heading", { name: "Your designs" })).toBeVisible();
};

test("creates a design with custom dimensions and rejects bad ones", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create a design" }).click();
  const create = page.getByRole("button", { name: "Create", exact: true });
  await page.getByLabel("Width (px)").fill("9000");
  await expect(create).toBeDisabled();
  await page.getByLabel("Width (px)").fill("640");
  await page.getByLabel("Height (px)").fill("360");
  await create.click();
  await expect(canvas(page)).toBeVisible();
  expect((await stored(page)).pages[0]).toMatchObject({ width: 640, height: 360 });
});

test("shows a real thumbnail, in grid and list views", async ({ page }) => {
  await newDesign(page);
  await setField(field(page, "Background colour hex code"), "#ff0000");
  await saved(page);
  await goBack(page);
  const image = designs(page).locator("img");
  const colour = () =>
    image.evaluate((img: HTMLImageElement) => {
      const c = document.createElement("canvas");
      const context = c.getContext("2d")!;
      if (!img.complete || !img.naturalWidth) return null;
      context.drawImage(img, 0, 0, 10, 10);
      return [...context.getImageData(5, 5, 1, 1).data];
    });
  await expect.poll(colour).toEqual([255, 0, 0, 255]);
  await page.getByRole("button", { name: "List view" }).click();
  await expect.poll(colour).toEqual([255, 0, 0, 255]);
});

test("renames, duplicates, searches and stars", async ({ page }) => {
  await newDesign(page);
  await goBack(page);
  await act(page, "Square post", "Rename");
  await page.getByLabel("Name", { exact: true }).fill("Summer sale");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(designs(page)).toHaveText(/Summer sale/);
  await act(page, "Summer sale", "Duplicate");
  await expect(designs(page)).toHaveCount(2);

  await page.getByRole("searchbox").fill("COPY");
  await expect(designs(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Star Summer sale copy" }).click();
  await page.getByRole("searchbox").fill("");
  await page.getByRole("link", { name: "Starred" }).click();
  await expect(designs(page)).toHaveCount(1);
  await expect(designs(page)).toHaveText(/Summer sale copy/);
});

test("trashes, restores and permanently deletes", async ({ page }) => {
  await newDesign(page);
  const url = page.url();
  await goBack(page);
  await act(page, "Square post", "Move to trash");
  await expect(designs(page)).toHaveCount(0);
  await page.goto(url);
  await expect(page.getByText("is in the trash")).toBeVisible();

  await page.goto("/?view=trash");
  await page.getByRole("button", { name: "Restore Square post" }).click();
  await expect(designs(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Your designs" }).click();
  await act(page, "Square post", "Move to trash");
  await page.getByRole("link", { name: "Trash" }).click();
  await page.getByRole("button", { name: "Delete Square post permanently" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(designs(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Delete Square post permanently" }).click();
  await page.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  await page.goto(url);
  await expect(page.getByText("This design is not in this browser")).toBeVisible();
});

test("groups designs into projects", async ({ page }) => {
  await newDesign(page);
  await goBack(page);
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Launch");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: "Actions for Square post" }).click();
  await page.getByRole("menuitem", { name: "Move to project" }).press("ArrowRight");
  await page.getByRole("menuitem", { name: "Launch" }).press("Enter");
  await page.getByRole("link", { name: "Launch" }).click();
  await expect(page.getByRole("heading", { name: "Launch", level: 1 })).toBeVisible();
  await expect(designs(page)).toHaveCount(1);
  await act(page, "project Launch", "Rename");
  await page.getByLabel("Project name").fill("Spring");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Spring", level: 1 })).toBeVisible();
  await act(page, "project Spring", "Delete project");
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByRole("heading", { name: "Your designs" })).toBeVisible();
  await expect(designs(page)).toHaveCount(1);
});

test("remembers the theme", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Use light mode" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

for (const theme of ["light", "dark"] as const) {
  test(`has no detectable accessibility problems (${theme})`, async ({ page }) => {
    test.slow(); // Scanning whole pages takes long on a busy machine.
    await page.emulateMedia({ colorScheme: theme });
    await newDesign(page);
    await page.getByRole("button", { name: "Add a heading" }).click();
    await saved(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Download" }).click();
    expect((await new AxeBuilder({ page }).include("[role=dialog]").analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await goBack(page);
    await expect(designs(page)).toHaveCount(1);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
