import { expect, test } from "@playwright/test";
import { at, canvas, drag, elements, field, layers, newDesign, saved, setField, stored, uploadImage, view } from "./helpers";

test.beforeEach(async ({ page }) => {
  await newDesign(page);
});
const press = (page: import("@playwright/test").Page, keys: string) => page.keyboard.press(keys);

test("adds and edits text, including Tamil and Hindi, as one undo step", async ({ page }) => {
  await page.getByRole("button", { name: "Add a heading" }).click();
  const centre = await at(page, 540, 540);
  await page.mouse.dblclick(centre.x, centre.y);
  const box = page.getByRole("textbox", { name: "Edit text" });
  await expect(box).toBeFocused();
  await box.pressSequentially("வணக்கம் नमस्ते Hi");
  await press(page, "Escape");
  await expect(box).toBeHidden();
  expect((await elements(page))[0]).toMatchObject({ text: "வணக்கம் नमस्ते Hi" });
  await press(page, "Control+z");
  expect((await elements(page))[0]).toMatchObject({ text: "Your heading" });
});

test("changes every text property", async ({ page }) => {
  await page.getByRole("button", { name: "Add body text" }).click();
  await page.getByLabel("Font", { exact: true }).selectOption({ label: "Lora" });
  await page.getByLabel("Weight").selectOption({ label: "Bold" });
  await setField(field(page, "Size"), "80");
  await setField(field(page, "Line height"), "2");
  await setField(field(page, "Letter spacing"), "5");
  await page.getByRole("button", { name: "Italic" }).click();
  await page.getByRole("button", { name: "Underline" }).click();
  await page.getByRole("button", { name: "Align right" }).click();
  await setField(field(page, "Colour hex code"), "f00");
  expect((await elements(page))[0]).toMatchObject({
    fontFamily: "Lora Variable", fontWeight: 700, fontSize: 80, lineHeight: 2, letterSpacing: 5,
    italic: true, underline: true, align: "right", fill: "#ff0000", height: 160,
  });
});

test("adds every shape and line, and edits fill and outline", async ({ page }) => {
  for (const name of ["Rectangle", "Ellipse", "Triangle", "Star", "Line", "Arrow"]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  await expect(layers(page)).toHaveCount(6);
  await page.getByRole("button", { name: "Ellipse", exact: true }).last().click();
  await setField(field(page, "Fill colour hex code"), "#123456");
  await page.getByLabel("Outline", { exact: true }).check();
  await setField(field(page, "Outline width"), "9");
  await page.getByLabel("Fill", { exact: true }).uncheck();
  await expect(page.getByLabel("Outline", { exact: true })).toBeDisabled();
  expect((await elements(page))[1]).toMatchObject({ shape: "ellipse", fill: null, strokeWidth: 9 });
});

test("drags with snapping, and undoes a drag in one step", async ({ page }) => {
  await page.getByRole("button", { name: "Rectangle", exact: true }).click(); // 324 x 324 at 378, 378
  await drag(page, await at(page, 540, 540), await at(page, 166, 700));
  // Left edge would land on 4; it snaps to the page edge.
  expect((await elements(page))[0]).toMatchObject({ x: 0 });
  expect(Math.abs((await elements(page))[0]!.y - 538)).toBeLessThan(4);
  await press(page, "Control+z");
  expect((await elements(page))[0]).toMatchObject({ x: 378, y: 378 });
  await press(page, "Control+Shift+z");
  expect((await elements(page))[0]).toMatchObject({ x: 0 });

  await press(page, "Control+z");
  await page.getByRole("button", { name: "Snap to edges" }).click();
  await drag(page, await at(page, 540, 540), await at(page, 166, 540));
  expect((await elements(page))[0]!.x).toBeGreaterThan(1);
});

test("resizes and rotates with the handles", async ({ page }) => {
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await drag(page, await at(page, 702, 540), await at(page, 902, 540));
  const [wide] = await elements(page);
  expect(wide!.x).toBeCloseTo(378, 0);
  expect(Math.abs(wide!.width - 524)).toBeLessThan(4);
  expect(wide!.height).toBeCloseTo(324, 0);

  // The rotation handle is 28 screen pixels above the top edge.
  const top = await at(page, 640, 378);
  const right = await at(page, 1000, 540);
  await drag(page, { x: top.x, y: top.y - 28 }, right);
  const [turned] = await elements(page);
  expect(turned!.rotation).toBeCloseTo(90, 0);
  expect(turned!.width).toBeCloseTo(wide!.width, 3);
  await press(page, "Control+z");
  await press(page, "Control+z");
  expect((await elements(page))[0]).toMatchObject({ width: 324, rotation: 0 });
});

test("rewraps text from its side and scales it from a corner", async ({ page }) => {
  await page.getByRole("button", { name: "Add a heading" }).click();
  await saved(page);
  const [before] = await elements(page);
  const right = before!.x + before!.width;
  const middle = before!.y + before!.height / 2;
  await drag(page, await at(page, right, middle), await at(page, right - 350, middle));
  const [narrow] = await elements(page);
  expect(narrow).toMatchObject({ type: "text", fontSize: (before as { fontSize: number }).fontSize });
  expect(narrow!.height).toBeCloseTo(before!.height * 2, 0);
  expect(narrow!.y).toBeCloseTo(before!.y, 0);

  const corner = { x: narrow!.x + narrow!.width, y: narrow!.y + narrow!.height };
  await drag(page, await at(page, corner.x, corner.y), await at(page, corner.x + narrow!.width / 2, corner.y + narrow!.height / 2));
  const [bigger] = await elements(page);
  expect((bigger as { fontSize: number }).fontSize / (before as { fontSize: number }).fontSize).toBeCloseTo(1.5, 1);
  expect(bigger!.height / narrow!.height).toBeCloseTo(1.5, 1);
});

test("selects several elements and moves them together", async ({ page }) => {
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await setField(field(page, "X"), "100");
  await page.getByRole("button", { name: "Ellipse", exact: true }).first().click();
  await setField(field(page, "X"), "600");
  await drag(page, await at(page, 20, 20), await at(page, 1000, 1000));
  await expect(page.getByRole("heading", { name: "2 elements" })).toBeVisible();
  await drag(page, await at(page, 262, 540), await at(page, 262, 640));
  const moved = await elements(page);
  expect(moved[0]!.y).toBeGreaterThan(450);
  expect(moved[1]!.y).toBeCloseTo(moved[0]!.y, 3);
  expect(moved[1]!.x - moved[0]!.x).toBeCloseTo(500, 3);
  const point = await at(page, 262, 640);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole("heading", { name: "Shape", exact: true, level: 2 })).toBeVisible();
});

test("copies, cuts and pastes", async ({ page, browserName }) => {
  // Playwright's WebKit build on Windows drops data set by a page's copy handler, even on a blank page.
  test.skip(browserName === "webkit" && process.platform === "win32", "No working clipboard in this WebKit build");
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await canvas(page).click({ position: { x: 5, y: 5 } });
  await press(page, "Control+a");
  await press(page, "Control+c");
  await press(page, "Control+v");
  await expect(layers(page)).toHaveCount(2);
  await press(page, "Control+x");
  await expect(layers(page)).toHaveCount(1);
  await press(page, "Control+v");
  await expect(layers(page)).toHaveCount(2);
});

test("duplicates, nudges and deletes", async ({ page }) => {
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await press(page, "Control+d");
  await expect(layers(page)).toHaveCount(2);
  const before = (await elements(page))[1]!;
  await press(page, "ArrowRight");
  await press(page, "Shift+ArrowDown");
  expect((await elements(page))[1]).toMatchObject({ x: before.x + 1, y: before.y + 10 });
  await press(page, "Delete");
  await expect(layers(page)).toHaveCount(1);
});

test("manages layers: reorder, rename, hide and lock", async ({ page }) => {
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.getByRole("button", { name: "Star", exact: true }).click();
  const order = async () => (await elements(page)).map((el) => el.name);
  expect(await order()).toEqual(["Rectangle", "Star"]);
  await layers(page).nth(0).dragTo(layers(page).nth(1));
  await expect.poll(order).toEqual(["Star", "Rectangle"]);
  await page.getByRole("button", { name: "Bring to front" }).click();
  await expect.poll(order).toEqual(["Rectangle", "Star"]);

  await layers(page).filter({ hasText: "Star" }).getByRole("button", { name: "Star", exact: true }).dblclick();
  await page.getByLabel("Layer name").fill("Badge");
  await press(page, "Enter");
  await expect(layers(page).filter({ hasText: "Badge" })).toHaveCount(1);

  await page.getByRole("button", { name: "Hide Rectangle" }).click();
  expect((await elements(page)).find((el) => el.name === "Rectangle")).toMatchObject({ hidden: true });

  await page.getByRole("button", { name: "Lock Badge" }).click();
  await drag(page, await at(page, 540, 540), await at(page, 700, 700));
  await press(page, "Delete");
  expect((await elements(page)).find((el) => el.name === "Badge")).toMatchObject({ locked: true, x: 378, y: 378 });
});

test("zooms, pans and fits", async ({ page }) => {
  const start = await view(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect((await view(page)).zoom).toBeCloseTo(start.zoom * 1.25, 4);
  const centre = await at(page, 540, 540);
  await page.mouse.move(centre.x, centre.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(start.zoom * 1.3);
  const after = await at(page, 540, 540);
  expect(after.x).toBeCloseTo(centre.x, 0);
  await page.keyboard.down("Space");
  await drag(page, centre, { x: centre.x + 80, y: centre.y });
  await page.keyboard.up("Space");
  expect((await at(page, 540, 540)).x).toBeCloseTo(after.x + 80, 0);
  await press(page, "Control+0");
  expect(await view(page)).toEqual(start);
});

test("changes opacity in one undo step, and the page background", async ({ page }) => {
  await setField(field(page, "Background colour hex code"), "#abcdef");
  expect((await stored(page)).pages[0]!.background).toBe("#abcdef");
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Opacity" });
  const box = (await slider.boundingBox())!;
  await drag(page, { x: box.x + box.width - 8, y: box.y + box.height / 2 }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect((await elements(page))[0]!.opacity).toBeCloseTo(0.5, 1);
  await page.getByRole("button", { name: "Undo" }).click();
  expect((await elements(page))[0]!.opacity).toBe(1);
});

test("reopens a design with text, an image and shapes unchanged", async ({ page }) => {
  await page.getByRole("button", { name: "Add a heading" }).click();
  await page.getByRole("button", { name: "Star", exact: true }).click();
  await uploadImage(page);
  await expect(layers(page)).toHaveCount(3);
  await setField(page.getByLabel("Design name"), "Kept");
  await expect.poll(async () => (await stored(page)).name).toBe("Kept");
  const before = await stored(page);
  await page.reload();
  await expect(layers(page)).toHaveCount(3);
  await expect(page.getByLabel("Design name")).toHaveValue("Kept");
  expect(await stored(page)).toEqual(before);
});

test("rejects files that are not really images", async ({ page }) => {
  await page.getByTestId("image-input").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg/>") });
  await expect(page.getByText('"fake.png" is not a PNG, JPG or WEBP image.')).toBeVisible();
  await expect(layers(page)).toHaveCount(0);
});

test("warns instead of overwriting a change made in another tab", async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole("button", { name: "Star", exact: true }).click();
  expect(await elements(other)).toHaveLength(1);
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await expect(page.getByText("changed in another tab")).toBeVisible();
  await page.getByRole("button", { name: "Save mine as a copy" }).click();
  await expect(page.getByLabel("Design name")).toHaveValue("Square post copy");
  expect((await elements(page)).map((el) => el.name)).toEqual(["Rectangle"]);
  expect((await elements(other)).map((el) => el.name)).toEqual(["Star"]);
});
