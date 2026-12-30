import { describe, expect, it } from "vitest";
import {
  applyCommand,
  assetIdsIn,
  boundsOf,
  cloneDocument,
  createDocument,
  createHistory,
  createImage,
  createLine,
  createShape,
  createText,
  endGroup,
  execute,
  parseDocument,
  redo,
  resizeFromTopLeft,
  rotate,
  undo,
  type DesignDocument,
} from "@/modules/document";
import { migrate } from "@/modules/document/migrations";

function sample() {
  const doc = createDocument("Test", 1000, 800);
  const page = doc.pages[0]!;
  const elements = [
    createShape(page, "rectangle"),
    createText(page, { name: "Title", text: "வணக்கம் नमस्ते", fontSize: 40 }),
    createLine(page, true),
    createImage(page, { id: "asset1", name: "Photo", width: 4000, height: 2000 }),
  ];
  const full = applyCommand(doc, { type: "add-elements", pageId: page.id, elements });
  return { doc: full, pageId: page.id, ids: elements.map((el) => el.id) as [string, string, string, string] };
}
const order = (doc: DesignDocument) => doc.pages[0]!.elements.map((el) => el.id);

describe("schema and migrations", () => {
  it("round-trips a document through JSON unchanged", () => {
    const { doc } = sample();
    expect(parseDocument(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, document: doc });
  });

  it.each([
    ["null", null],
    ["no version", { id: "x" }],
    ["fractional version", { schemaVersion: 1.5 }],
    ["missing pages", { schemaVersion: 1, id: "x", name: "x", pages: [] }],
  ])("rejects %s", (_name, raw) => {
    expect(parseDocument(raw)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("rejects bad element values and duplicate IDs", () => {
    const { doc } = sample();
    const page = doc.pages[0]!;
    const withElements = (elements: unknown[]) => ({ ...doc, pages: [{ ...page, elements }] });
    expect(parseDocument(withElements([{ ...page.elements[0], fill: "url(x)" }])).ok).toBe(false);
    expect(parseDocument(withElements([{ ...page.elements[0], width: -1 }])).ok).toBe(false);
    expect(parseDocument(withElements([page.elements[0], page.elements[0]])).ok).toBe(false);
  });

  it("reports documents from a newer version instead of guessing", () => {
    expect(parseDocument({ ...sample().doc, schemaVersion: 99 })).toMatchObject({
      ok: false,
      reason: "newer-version",
    });
  });

  it("runs migrations in sequence without changing the input", () => {
    const raw = Object.freeze({ schemaVersion: 1, trail: "a" });
    const table = {
      1: (d: Record<string, unknown>) => ({ ...d, trail: `${d.trail}b` }),
      2: (d: Record<string, unknown>) => ({ ...d, trail: `${d.trail}c` }),
    };
    expect(migrate(raw, 1, 3, table)).toEqual({ schemaVersion: 3, trail: "abc" });
    expect(() => migrate(raw, 1, 4, table)).toThrow("version 3");
  });
});

describe("commands", () => {
  it("does not mutate, and shares what did not change", () => {
    const { doc, pageId, ids } = sample();
    const before = structuredClone(doc);
    const next = applyCommand(doc, { type: "update-elements", pageId, patches: { [ids[0]]: { x: 5 } } });
    expect(doc).toEqual(before);
    expect(next.pages[0]!.elements[0]).toMatchObject({ x: 5 });
    expect(next.pages[0]!.elements[1]).toBe(doc.pages[0]!.elements[1]);
  });

  it("returns the same document when nothing changes", () => {
    const { doc, pageId, ids } = sample();
    const x = doc.pages[0]!.elements[0]!.x;
    expect(applyCommand(doc, { type: "update-elements", pageId, patches: { [ids[0]]: { x } } })).toBe(doc);
    expect(applyCommand(doc, { type: "remove-elements", pageId, ids: ["nope"] })).toBe(doc);
    expect(applyCommand(doc, { type: "restack-elements", pageId, ids: [ids[3]], move: "forward" })).toBe(doc);
    expect(applyCommand(doc, { type: "rename-document", name: "  " })).toBe(doc);
  });

  it("restacks single elements and blocks", () => {
    const { doc, pageId, ids } = sample();
    const [a, b, c, d] = ids;
    const run = (picked: string[], move: "forward" | "backward" | "front" | "back") =>
      order(applyCommand(doc, { type: "restack-elements", pageId, ids: picked, move }));
    expect(run([a], "forward")).toEqual([b, a, c, d]);
    expect(run([a, b], "forward")).toEqual([c, a, b, d]);
    expect(run([c, d], "forward")).toEqual([a, b, c, d]);
    expect(run([c, d], "backward")).toEqual([a, c, d, b]);
    expect(run([a, c], "front")).toEqual([b, d, a, c]);
    expect(run([b, d], "back")).toEqual([b, d, a, c]);
  });

  it("moves an element to a final index", () => {
    const { doc, pageId, ids } = sample();
    const [a, b, c, d] = ids;
    expect(order(applyCommand(doc, { type: "move-element", pageId, id: a, index: 2 }))).toEqual([b, c, a, d]);
    expect(order(applyCommand(doc, { type: "move-element", pageId, id: d, index: 0 }))).toEqual([d, a, b, c]);
  });
});

describe("history", () => {
  const move = (pageId: string, id: string, x: number) =>
    ({ type: "update-elements", pageId, patches: { [id]: { x } } }) as const;

  it("undoes and redoes, and drops the redo branch on a new edit", () => {
    const { doc, pageId, ids } = sample();
    let h = execute(createHistory(doc), move(pageId, ids[0], 1));
    h = execute(h, move(pageId, ids[0], 2));
    h = undo(undo(h));
    expect(h.present).toBe(doc);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present.pages[0]!.elements[0]!.x).toBe(1);
    h = execute(h, move(pageId, ids[0], 9));
    expect(redo(h)).toBe(h);
  });

  it("treats one gesture as one step", () => {
    const { doc, pageId, ids } = sample();
    let h = createHistory(doc);
    for (const x of [1, 2, 3]) h = execute(h, move(pageId, ids[0], x), "drag");
    h = execute(endGroup(h), move(pageId, ids[0], 4), "drag");
    expect(h.past).toHaveLength(2);
    expect(undo(h).present.pages[0]!.elements[0]!.x).toBe(3);
    expect(undo(undo(h)).present).toBe(doc);
  });
});

describe("geometry and copies", () => {
  it("computes bounds of a rotated box", () => {
    const b = boundsOf({ x: 0, y: 0, width: 100, height: 50, rotation: 90 });
    expect(b.x).toBeCloseTo(25);
    expect(b.y).toBeCloseTo(-25);
    expect(b.width).toBeCloseTo(50);
    expect(b.height).toBeCloseTo(100);
  });

  it("keeps the visual top-left corner fixed when a rotated box grows", () => {
    const corner = (b: { x: number; y: number; width: number; height: number }) => {
      const offset = rotate({ x: -b.width / 2, y: -b.height / 2 }, 30);
      return { x: b.x + b.width / 2 + offset.x, y: b.y + b.height / 2 + offset.y };
    };
    const box = { x: 10, y: 20, width: 200, height: 40, rotation: 30 };
    const grown = resizeFromTopLeft(box, 200, 90);
    expect(corner(grown).x).toBeCloseTo(corner(box).x);
    expect(corner(grown).y).toBeCloseTo(corner(box).y);
  });

  it("clones with new IDs and remapped assets", () => {
    const { doc } = sample();
    const copy = cloneDocument(doc, "Copy", new Map([["asset1", "asset2"]]));
    const idsOf = (d: DesignDocument) => [d.id, d.pages[0]!.id, ...order(d)];
    expect(idsOf(copy).some((id) => idsOf(doc).includes(id))).toBe(false);
    expect(assetIdsIn(copy)).toEqual(["asset2"]);
    expect(parseDocument(copy).ok).toBe(true);
  });
});
