import { describe, expect, it } from "vitest";
import {
  applyCommand, createDocument, createLine, createPage, createShape, createText, parseDocument, resizePage,
  type DesignDocument,
} from "@/modules/document";
import { createEditorStore, pageOf } from "@/modules/editor/store";

const ids = (doc: DesignDocument) => doc.pages.map((p) => p.id);
function threePages() {
  let doc = createDocument("D", 100, 100);
  for (const index of [1, 2]) doc = applyCommand(doc, { type: "add-page", page: createPage(100, 100), index });
  return doc;
}

describe("page commands", () => {
  it("adds, moves and removes pages without mutating", () => {
    const doc = threePages();
    const [a, b, c] = ids(doc) as [string, string, string];
    expect(ids(applyCommand(doc, { type: "move-page", pageId: a, index: 2 }))).toEqual([b, c, a]);
    expect(ids(applyCommand(doc, { type: "move-page", pageId: c, index: 0 }))).toEqual([c, a, b]);
    expect(applyCommand(doc, { type: "move-page", pageId: b, index: 1 })).toBe(doc);
    expect(ids(applyCommand(doc, { type: "remove-page", pageId: b }))).toEqual([a, c]);
    expect(ids(doc)).toEqual([a, b, c]);
    expect(parseDocument(doc).ok).toBe(true);
  });
  it("never removes the last page", () => {
    const doc = createDocument("D", 100, 100);
    expect(applyCommand(doc, { type: "remove-page", pageId: doc.pages[0]!.id })).toBe(doc);
  });
});

describe("resizePage", () => {
  const page = createPage(1000, 1000);
  const full = {
    ...page,
    elements: [
      { ...createShape(page, "rectangle"), x: 0, y: 0, width: 100, height: 100, cornerRadius: 10 },
      createText(page, { name: "t", text: "t", fontSize: 40 }),
      createLine(page, true),
    ],
  };
  it("scales content to fit and centres it", () => {
    const [shape, text, line] = resizePage(full, 2000, 4000, true).elements;
    expect(shape).toMatchObject({ x: 0, y: 1000, width: 200, height: 200, cornerRadius: 20 });
    expect(text).toMatchObject({ fontSize: 80, width: 1400 });
    expect(line!.y + line!.height / 2).toBeCloseTo(2000);
  });
  it("can keep content at its size, still centred", () => {
    expect(resizePage(full, 1200, 800, false).elements[0]).toMatchObject({ x: 100, y: -100, width: 100, cornerRadius: 10 });
  });
  it("stays valid at extreme sizes", () => {
    const doc = createDocument("D", 1000, 1000);
    for (const [w, h] of [[16, 16], [8000, 8000]] as const) {
      expect(parseDocument({ ...doc, pages: [resizePage(full, w, h, true)] }).ok).toBe(true);
    }
  });
});

describe("the current page", () => {
  it("follows additions, deletions, undo and redo", () => {
    const store = createEditorStore(createDocument("D", 100, 100));
    const s = () => store.getState();
    const first = s().pageId;
    s().addPage();
    const second = s().pageId;
    expect(second).not.toBe(first);
    s().run({ type: "update-page", pageId: second, patch: { background: "#ff0000" } });
    s().goToPage(first);
    s().undo(); // Shows the page whose background is being undone.
    expect(s().pageId).toBe(second);
    s().run({ type: "remove-page", pageId: second });
    expect(s().pageId).toBe(first);
    s().undo();
    expect(s().pageId).toBe(second);
    s().undo();
    expect(s().pageId).toBe(first);
    expect(pageOf(s()).id).toBe(first);
  });
  it("drops the selection when the page changes", () => {
    const store = createEditorStore(threePages());
    const s = () => store.getState();
    const shape = createShape(pageOf(s()), "star");
    s().run({ type: "add-elements", pageId: s().pageId, elements: [shape] });
    s().select([shape.id]);
    s().goToPage(s().history.present.pages[1]!.id);
    expect(s().selection).toEqual([]);
  });
});
