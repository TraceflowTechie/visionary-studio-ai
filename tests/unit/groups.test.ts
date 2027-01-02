import { describe, expect, it } from "vitest";
import {
  alignUnits, applyCommand, clickTarget, cloneElements, createDocument, createShape, distributeUnits, parseDocument,
  resizePage, selectedUnits, type Command, type DesignDocument, type DesignElement,
} from "@/modules/document";
import { letterClusters } from "@/modules/rendering/text";
import { createEditorStore, pageOf } from "@/modules/editor/store";

const blank = createDocument("D", 1000, 1000);
const pageId = blank.pages[0]!.id;
const box = (id: string, x: number, y = 0, width = 100, height = 100): DesignElement => ({
  ...createShape(blank.pages[0]!, "rectangle"), id, x, y, width, height,
});
const run = (doc: DesignDocument, ...commands: Command[]) => commands.reduce(applyCommand, doc);
const order = (doc: DesignDocument) => doc.pages[0]!.elements.map((el) => el.id).join("");
/** Five elements, a at the bottom. */
const five = run(blank, { type: "add-elements", pageId, elements: [..."abcde"].map((id, i) => box(id, i * 150)) });
const group = (...ids: string[]): Command => ({ type: "group-elements", pageId, ids, groupId: ids.join("") });

describe("groups", () => {
  it("bring their members together at the topmost", () => {
    const doc = run(five, group("a", "d"));
    expect(order(doc)).toBe("bcade");
    expect(parseDocument(doc).ok).toBe(true);
    expect(run(doc, group("a", "d"))).toBe(doc);
  });
  it("never have a single member", () => {
    const doc = run(five, group("a", "b"), { type: "remove-elements", pageId, ids: ["a"] });
    expect(doc.pages[0]!.elements.every((el) => el.groupId === null)).toBe(true);
    const moved = run(five, group("a", "b"), group("b", "c"));
    expect(moved.pages[0]!.elements.map((el) => el.groupId)).toEqual([null, "bc", "bc", null, null]);
  });
  it("move as one through the layers and are never split", () => {
    const doc = run(five, group("b", "c"));
    const restack = (ids: string[], move: "forward" | "backward" | "front" | "back") =>
      order(run(doc, { type: "restack-elements", pageId, ids, move }));
    expect(restack(["a"], "forward")).toBe("bcade");
    expect(restack(["d"], "backward")).toBe("adbce");
    expect(restack(["b", "c"], "front")).toBe("adebc");
    expect(restack(["b"], "forward")).toBe("acbde");
    expect(restack(["c"], "forward")).toBe("abcde");
    const move = (id: string, index: number) => order(run(doc, { type: "move-element", pageId, id, index }));
    expect(move("a", 1)).toBe("bcade");
    expect(move("b", 4)).toBe("adebc");
    expect(move("b", 2)).toBe("acbde");
    expect(move("e", 1)).toBe("aebcd");
  });
  it("become new groups when copied", () => {
    const doc = run(five, group("b", "c"));
    const copies = cloneElements(doc.pages[0]!.elements, 0);
    const [, b, c, d] = copies;
    expect(b!.groupId).toBe(c!.groupId);
    expect(b!.groupId).not.toBe("bc");
    expect(d!.groupId).toBeNull();
  });
  it("are picked whole until someone works inside them", () => {
    const { elements } = run(five, group("b", "c")).pages[0]!;
    expect(clickTarget(elements, [], "b")).toEqual(["b", "c"]);
    expect(clickTarget(elements, ["b", "c"], "b")).toEqual(["b", "c"]);
    expect(clickTarget(elements, ["b"], "c")).toEqual(["c"]);
    expect(clickTarget(elements, ["b"], "a")).toEqual(["a"]);
    expect(selectedUnits(elements, ["a", "b", "c"]).map((u) => u.length)).toEqual([1, 2]);
    expect(selectedUnits(elements, ["a", "b"]).map((u) => u.length)).toEqual([1, 1]);
  });
  it("group and ungroup in one undo step each", () => {
    const store = createEditorStore(five);
    const groups = () => pageOf(store.getState()).elements.map((el) => el.groupId !== null);
    store.getState().select(["a"]);
    store.getState().groupSelection();
    expect(store.getState().history.past).toHaveLength(0);
    store.getState().select(["a", "b"]);
    store.getState().groupSelection();
    expect(groups()).toEqual([true, true, false, false, false]);
    store.getState().ungroupSelection();
    expect(groups()).toEqual([false, false, false, false, false]);
    store.getState().undo();
    expect(groups()[0]).toBe(true);
    store.getState().undo();
    expect(store.getState().history.present).toBe(five);
  });
});

describe("aligning and spacing", () => {
  const units = [[box("a", 0, 0)], [box("b", 200, 50, 50), box("c", 250, 80, 50)], [box("d", 900, 10)]];
  it("lines up with each other, keeping a group's layout", () => {
    expect(alignUnits(units, "left")).toMatchObject({ a: { x: 0 }, b: { x: 0, y: 50 }, c: { x: 50, y: 80 }, d: { x: 0 } });
    expect(alignUnits(units, "bottom")).toMatchObject({ a: { y: 80 }, b: { x: 200, y: 50 }, c: { y: 80 }, d: { y: 80 } });
  });
  it("lines up with a box", () => {
    const page = { x: 0, y: 0, width: 1000, height: 1000 };
    expect(alignUnits([units[0]!], "centre", page)).toEqual({ a: { x: 450, y: 0 } });
    expect(alignUnits([units[0]!], "right", page)).toEqual({ a: { x: 900, y: 0 } });
  });
  it("makes gaps equal without moving the ends", () => {
    const patches = distributeUnits(units, "x");
    expect(patches).toMatchObject({ a: { x: 0 }, b: { x: 450 }, c: { x: 500 }, d: { x: 900 } });
    expect(distributeUnits(units.slice(0, 2), "x")).toEqual({});
  });
  it("leaves a group with a locked member alone", () => {
    const doc = run(five, group("a", "b"), { type: "update-elements", pageId, patches: { a: { locked: true } } });
    const store = createEditorStore(doc);
    store.getState().select(["a", "b"]);
    store.getState().alignSelection("bottom", false);
    expect(store.getState().history.present).toBe(doc);
  });
});

it("keeps guides in place when the page is resized", () => {
  const page = { ...blank.pages[0]!, guides: { x: [100, 990], y: [500] } };
  expect(resizePage(page, 500, 500, true).guides).toEqual({ x: [50, 495], y: [250] });
  expect(resizePage(page, 800, 1000, false).guides).toEqual({ x: [0], y: [500] });
});

it("keeps joined Tamil and Hindi letters in one piece", () => {
  expect(letterClusters("ab")).toEqual(["a", "b"]);
  expect(letterClusters("क्षत्रिय")).toEqual(["क्ष", "त्रि", "य"]);
  expect(letterClusters("विद्यार्थी")).toEqual(["वि", "द्या", "र्थी"]);
  expect(letterClusters("ஸ்ரீ க்ஷ")).toEqual(["ஸ்ரீ", " ", "க்ஷ"]);
  expect(letterClusters("பொங்கல்")).toEqual(["பொ", "ங்", "க", "ல்"]);
});
