import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { amend, createDocument, createHistory, createLine, createShape, createText, execute, undo } from "@/modules/document";
import { createAutosaver, type SaveStatus } from "@/modules/editor/autosave";
import { snapBox } from "@/modules/editor/snapping";
import { fitText, transformElement } from "@/modules/editor/transform";
import { safeFileName } from "@/modules/export/download";
import { ConflictError } from "@/modules/storage";

const page = createDocument("T", 1000, 1000).pages[0]!;
const still = { scaleX: 1, scaleY: 1, rotation: 0 };

describe("snapBox", () => {
  const target = { x: 0, y: 0, width: 1000, height: 1000 };
  it("snaps to the nearest edge or centre within the threshold", () => {
    const result = snapBox({ x: 447, y: 3, width: 100, height: 50 }, [target], 5);
    expect(result).toEqual({ dx: 3, dy: -3, guides: [{ axis: "x", position: 500 }, { axis: "y", position: 0 }] });
  });
  it("snaps to guides", () => {
    const result = snapBox({ x: 297, y: 300, width: 100, height: 50 }, [target], 5, { x: [300], y: [] });
    expect(result).toEqual({ dx: 3, dy: 0, guides: [{ axis: "x", position: 300 }] });
  });
  it("does nothing out of range", () => {
    expect(snapBox({ x: 300, y: 300, width: 100, height: 50 }, [target], 5)).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});

describe("transformElement", () => {
  const measure = (el: { fontSize: number; width: number; curve: number }, natural = false) =>
    el.curve !== 0
      ? { width: 300, height: 120 }
      : { width: natural ? 400 : el.width, height: natural ? 30 : (el.fontSize * 1000) / el.width };

  it("resizes a shape about its new centre", () => {
    const el = { ...createShape(page, "rectangle"), x: 0, y: 0, width: 100, height: 100 };
    expect(transformElement(el, { ...still, centerX: 100, centerY: 50, scaleX: 2 }, "middle-right", measure)).toEqual({
      x: 0, y: 0, width: 200, height: 100, rotation: 0,
    });
  });
  it("rewraps text from the side and scales it from a corner", () => {
    const el = { ...createText(page, { name: "t", text: "t", fontSize: 20 }), x: 0, y: 0, width: 100, height: 200 };
    const side = transformElement(el, { ...still, centerX: 100, centerY: 100, scaleX: 2 }, "middle-right", measure);
    expect(side).toMatchObject({ x: 0, y: 0, width: 200, height: 100 });
    expect(side.fontSize).toBeUndefined();
    const corner = transformElement(el, { ...still, centerX: 100, centerY: 200, scaleX: 2, scaleY: 2 }, "bottom-right", measure);
    expect(corner).toMatchObject({ x: 0, y: 0, width: 200, fontSize: 40, height: 200 });
  });
  it("only changes the length of a line dragged by its end", () => {
    const el = createLine(page, true);
    const patch = transformElement(el, { ...still, centerX: 500, centerY: 500, scaleX: 0.5 }, "middle-left", measure);
    expect(patch).toMatchObject({ width: el.width / 2, height: el.height });
    expect(patch.strokeWidth).toBeUndefined();
  });
  it("bends and straightens text about its centre", () => {
    const el = { ...createText(page, { name: "t", text: "t", fontSize: 20 }), x: 100, y: 100, width: 200, height: 100 };
    const bent = fitText(el, { curve: 50 }, measure);
    expect(bent).toEqual({ curve: 50, x: 50, y: 90, width: 300, height: 120 });
    expect(fitText({ ...el, ...bent } as typeof el, { curve: 0 }, measure)).toEqual({ curve: 0, x: 0, y: 135, width: 400, height: 30 });
    const scaled = transformElement({ ...el, ...bent } as typeof el, { ...still, centerX: 500, centerY: 500, scaleX: 2, scaleY: 2 }, "bottom-right", measure);
    expect(scaled).toMatchObject({ fontSize: 40, x: 350, y: 440 });
  });
  it("leaves text height alone when only colour changes", () => {
    const el = createText(page, { name: "t", text: "t", fontSize: 20 });
    expect(fitText(el, { fill: "#ff0000" }, measure)).toEqual({ fill: "#ff0000" });
  });
});

it("amend corrects the present without adding an undo step", () => {
  const doc = createDocument("A", 100, 100);
  const h = amend(execute(createHistory(doc), { type: "rename-document", name: "B" }), { type: "rename-document", name: "C" });
  expect(h.present.name).toBe("C");
  expect(undo(h).present).toBe(doc);
});

it("makes safe file names", () => {
  expect(safeFileName('a/b:c*"d". ')).toBe("a b c d");
  expect(safeFileName("..")).toBe("design");
  expect(safeFileName("பொங்கல்")).toBe("பொங்கல்");
});

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(save: (doc: unknown, revision: number) => Promise<number>) {
    const document = createDocument("A", 100, 100);
    const statuses: SaveStatus[] = [];
    const repository = { save: vi.fn(save), setThumbnail: vi.fn(async () => {}) };
    const saver = createAutosaver({
      document, revision: 1, needsThumbnail: false, repository,
      renderThumbnail: async () => new Blob(),
      onStatus: (status) => statuses.push(status),
    });
    return { document, statuses, repository, saver };
  }

  it("saves once after a pause, then again for changes made while saving", async () => {
    const { document, statuses, repository, saver } = setup(async (_doc, revision) => {
      if (revision === 1) saver.update({ ...document, name: "D" });
      return revision + 1;
    });
    saver.update({ ...document, name: "B" });
    saver.update({ ...document, name: "C" });
    await vi.runAllTimersAsync();
    expect(repository.save.mock.calls.map(([doc, rev]) => [(doc as { name: string }).name, rev])).toEqual([["C", 1], ["D", 2]]);
    expect(statuses.at(-1)).toBe("saved");
    expect(saver.isDirty()).toBe(false);
  });

  it("stops for good on a conflict", async () => {
    const { document, statuses, repository, saver } = setup(async () => Promise.reject(new ConflictError()));
    saver.update({ ...document, name: "B" });
    expect(await saver.flush()).toBe(false);
    saver.update({ ...document, name: "C" });
    expect(await saver.flush()).toBe(false);
    expect(repository.save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe("conflict");
  });

  it("can retry after a temporary failure", async () => {
    let fail = true;
    const { document, statuses, saver } = setup(async (_doc, revision) => {
      if (fail) throw new Error("disk full");
      return revision + 1;
    });
    saver.update({ ...document, name: "B" });
    expect(await saver.flush()).toBe(false);
    expect(statuses.at(-1)).toBe("error");
    fail = false;
    expect(await saver.flush()).toBe(true);
  });
});
