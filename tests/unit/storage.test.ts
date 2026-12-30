import "fake-indexeddb/auto";
import { openDB } from "idb";
import { beforeEach, describe, expect, it } from "vitest";
import { applyCommand, createDocument, createImage } from "@/modules/document";
import { ConflictError, NotFoundError, type Storage } from "@/modules/storage";
import { createIndexedDbStorage } from "@/modules/storage/indexeddb";

let storage: Storage;
let dbName: string;
let counter = 0;
beforeEach(() => {
  dbName = `test-${counter++}`;
  storage = createIndexedDbStorage(dbName);
});

const addAsset = () =>
  storage.assets.add({ name: "a", mimeType: "image/png", width: 10, height: 10, blob: new Blob(["x"]) });

function designWithImage(assetId: string) {
  const doc = createDocument("With image", 100, 100);
  const page = doc.pages[0]!;
  const image = createImage(page, { id: assetId, name: "i", width: 10, height: 10 });
  return applyCommand(doc, { type: "add-elements", pageId: page.id, elements: [image] });
}

describe("designs", () => {
  it("saves and reopens a design with nothing lost", async () => {
    const doc = designWithImage((await addAsset()).id);
    await storage.designs.create(doc);
    const edited = applyCommand(doc, { type: "rename-document", name: "Edited" });
    expect(await storage.designs.save(edited, 1)).toBe(2);

    const reopened = await createIndexedDbStorage(dbName).designs.load(doc.id);
    expect(reopened?.result).toEqual({ ok: true, document: edited });
    expect(reopened?.summary).toMatchObject({ name: "Edited", revision: 2 });
  });

  it("refuses to overwrite a change made elsewhere", async () => {
    const doc = createDocument("A", 100, 100);
    await storage.designs.create(doc);
    await storage.designs.save({ ...doc, name: "First tab" }, 1);
    await expect(storage.designs.save({ ...doc, name: "Second tab" }, 1)).rejects.toThrow(ConflictError);
    expect((await storage.designs.load(doc.id))?.summary.name).toBe("First tab");
  });

  it("does not recreate a deleted design on save", async () => {
    const doc = createDocument("A", 100, 100);
    await storage.designs.create(doc);
    await storage.designs.delete(doc.id);
    await expect(storage.designs.save(doc, 1)).rejects.toThrow(NotFoundError);
    expect(await storage.designs.list()).toEqual([]);
  });

  it("reports a damaged document and leaves it untouched", async () => {
    const doc = createDocument("A", 100, 100);
    await storage.designs.create(doc);
    const db = await openDB(dbName);
    const damaged = { id: doc.id, data: { ...doc, pages: "oops" } };
    await db.put("documents", damaged);
    expect((await storage.designs.load(doc.id))?.result.ok).toBe(false);
    await expect(storage.designs.rename(doc.id, "B")).rejects.toThrow("damaged");
    expect(await db.get("documents", doc.id)).toEqual(damaged);
    db.close();
  });

  it("renames in both the summary and the document", async () => {
    const doc = createDocument("A", 100, 100);
    await storage.designs.create(doc);
    await storage.designs.rename(doc.id, "B");
    const loaded = await storage.designs.load(doc.id);
    expect(loaded?.summary.name).toBe("B");
    expect(loaded?.result).toMatchObject({ document: { name: "B" } });
  });

  it("deletes images only when no other design uses them", async () => {
    const shared = await addAsset();
    const own = await addAsset();
    const a = designWithImage(shared.id);
    const page = a.pages[0]!;
    const both = applyCommand(a, {
      type: "add-elements",
      pageId: page.id,
      elements: [createImage(page, { id: own.id, name: "i", width: 1, height: 1 })],
    });
    await storage.designs.create(both);
    await storage.designs.create(designWithImage(shared.id));
    await storage.designs.delete(both.id);
    expect(await storage.assets.get(shared.id)).not.toBeNull();
    expect(await storage.assets.get(own.id)).toBeNull();
  });
});

it("returns images and thumbnails exactly as stored", async () => {
  const asset = await addAsset();
  const loaded = await storage.assets.get(asset.id);
  expect(loaded).toMatchObject({ name: "a", mimeType: "image/png" });
  expect(await loaded!.blob.text()).toBe("x");
  const doc = createDocument("A", 100, 100);
  await storage.designs.create(doc);
  await storage.designs.setThumbnail(doc.id, new Blob(["thumb"], { type: "image/png" }), 1);
  const [summary] = await storage.designs.list();
  expect(summary).toMatchObject({ thumbnailRevision: 1 });
  expect(summary!.thumbnail!.type).toBe("image/png");
  expect(await summary!.thumbnail!.text()).toBe("thumb");
});

describe("projects", () => {
  it("keeps the designs of a deleted project", async () => {
    const project = await storage.projects.create("Launch");
    const doc = createDocument("A", 100, 100);
    await storage.designs.create(doc, project.id);
    await storage.projects.delete(project.id);
    expect(await storage.projects.list()).toEqual([]);
    expect(await storage.designs.list()).toMatchObject([{ id: doc.id, projectId: null }]);
  });
});
