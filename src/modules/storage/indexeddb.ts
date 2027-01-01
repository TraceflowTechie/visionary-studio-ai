import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { createId } from "@/lib/id";
import { parseDocument, type DesignDocument } from "@/modules/document";
import {
  ConflictError,
  NotFoundError,
  type Asset,
  type DesignSummary,
  type Project,
  type Storage,
} from "./types";

/** Files are stored as raw bytes, because Safari can refuse to store Blobs (in private windows, for example). */
interface StoredFile {
  type: string;
  bytes: ArrayBuffer;
}
type StoredSummary = Omit<DesignSummary, "thumbnail" | "pageCount"> & {
  thumbnail: StoredFile | null;
  /** Missing from designs last saved before multiple pages were supported. */
  pageCount?: number;
};
type StoredAsset = Omit<Asset, "blob"> & { file: StoredFile };

const toStored = async (blob: Blob): Promise<StoredFile> => ({ type: blob.type, bytes: await blob.arrayBuffer() });
const toBlob = (file: StoredFile) => new Blob([file.bytes], { type: file.type });
const toSummary = (stored: StoredSummary): DesignSummary => ({
  ...stored,
  pageCount: stored.pageCount ?? 1,
  thumbnail: stored.thumbnail && toBlob(stored.thumbnail),
});

interface StudioDB extends DBSchema {
  /** Summaries are separate from documents so the dashboard can list designs without loading them. */
  designs: { key: string; value: StoredSummary };
  /** Raw JSON: it is migrated and validated on every read. */
  documents: { key: string; value: { id: string; data: unknown } };
  projects: { key: string; value: Project };
  assets: { key: string; value: StoredAsset };
}

function open(name: string, onClose: () => void): Promise<IDBPDatabase<StudioDB>> {
  return openDB<StudioDB>(name, 1, {
    upgrade(db) {
      db.createObjectStore("designs", { keyPath: "id" });
      db.createObjectStore("documents", { keyPath: "id" });
      db.createObjectStore("projects", { keyPath: "id" });
      db.createObjectStore("assets", { keyPath: "id" });
    },
    blocking(_current, _blocked, event) {
      // Let a newer version of the app in another tab upgrade the database.
      (event.target as IDBDatabase).close();
      onClose();
    },
    terminated: onClose,
  });
}

function fieldsFrom(doc: DesignDocument) {
  const page = doc.pages[0]!;
  return { name: doc.name, width: page.width, height: page.height, pageCount: doc.pages.length };
}

/** Finds asset references in raw data, including documents this version cannot validate. */
function collectAssetIds(value: unknown, into: Set<string>): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectAssetIds(item, into);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (key === "assetId" && typeof item === "string") into.add(item);
      else collectAssetIds(item, into);
    }
  }
  return into;
}

export function createIndexedDbStorage(name = "visionary-studio"): Storage {
  let connection: Promise<IDBPDatabase<StudioDB>> | null = null;
  const database = () => {
    const reset = () => {
      connection = null;
    };
    connection ??= open(name, reset).catch((error) => {
      reset();
      throw error;
    });
    return connection;
  };

  async function patchSummary(id: string, patch: (summary: StoredSummary) => StoredSummary) {
    const tx = (await database()).transaction("designs", "readwrite");
    const summary = await tx.store.get(id);
    if (summary) await tx.store.put(patch(summary));
    await tx.done;
    if (!summary) throw new NotFoundError();
  }

  return {
    designs: {
      async list() {
        const designs = await (await database()).getAll("designs");
        return designs.sort((a, b) => b.updatedAt - a.updatedAt).map(toSummary);
      },

      async load(id) {
        const tx = (await database()).transaction(["designs", "documents"]);
        const [summary, record] = await Promise.all([
          tx.objectStore("designs").get(id),
          tx.objectStore("documents").get(id),
        ]);
        if (!summary || !record) return null;
        return { summary: toSummary(summary), result: parseDocument(record.data) };
      },

      async create(document, projectId = null) {
        const now = Date.now();
        const summary = {
          id: document.id,
          ...fieldsFrom(document),
          createdAt: now,
          updatedAt: now,
          starred: false,
          projectId,
          trashedAt: null,
          revision: 1,
          thumbnail: null,
          thumbnailRevision: null,
        };
        const tx = (await database()).transaction(["designs", "documents"], "readwrite");
        await Promise.all([
          tx.objectStore("designs").add(summary),
          tx.objectStore("documents").add({ id: document.id, data: document }),
          tx.done,
        ]);
        return summary;
      },

      async save(document, baseRevision) {
        const tx = (await database()).transaction(["designs", "documents"], "readwrite");
        const summary = await tx.objectStore("designs").get(document.id);
        if (!summary || summary.revision !== baseRevision) {
          await tx.done;
          throw summary ? new ConflictError() : new NotFoundError();
        }
        const revision = baseRevision + 1;
        await Promise.all([
          tx
            .objectStore("designs")
            .put({ ...summary, ...fieldsFrom(document), updatedAt: Date.now(), revision }),
          tx.objectStore("documents").put({ id: document.id, data: document }),
          tx.done,
        ]);
        return revision;
      },

      async rename(id, newName) {
        const loaded = await this.load(id);
        if (!loaded) throw new NotFoundError();
        if (!loaded.result.ok) throw new Error(loaded.result.message);
        await this.save({ ...loaded.result.document, name: newName }, loaded.summary.revision);
      },

      update: (id, patch) => patchSummary(id, (summary) => ({ ...summary, ...patch })),

      async setThumbnail(id, blob, revision) {
        const thumbnail = await toStored(blob);
        await patchSummary(id, (summary) => ({ ...summary, thumbnail, thumbnailRevision: revision }));
      },

      async delete(id) {
        const tx = (await database()).transaction(["designs", "documents", "assets"], "readwrite");
        const documents = tx.objectStore("documents");
        const orphans = new Set<string>();
        const stillUsed = new Set<string>();
        for await (const cursor of documents) {
          collectAssetIds(cursor.value.data, cursor.value.id === id ? orphans : stillUsed);
        }
        await Promise.all([
          tx.objectStore("designs").delete(id),
          documents.delete(id),
          ...[...orphans].filter((a) => !stillUsed.has(a)).map((a) => tx.objectStore("assets").delete(a)),
          tx.done,
        ]);
      },
    },

    projects: {
      async list() {
        const projects = await (await database()).getAll("projects");
        return projects.sort((a, b) => a.name.localeCompare(b.name));
      },
      async create(projectName) {
        const project = { id: createId(), name: projectName, createdAt: Date.now() };
        await (await database()).add("projects", project);
        return project;
      },
      async rename(id, projectName) {
        const tx = (await database()).transaction("projects", "readwrite");
        const project = await tx.store.get(id);
        if (project) await tx.store.put({ ...project, name: projectName });
        await tx.done;
      },
      async delete(id) {
        const tx = (await database()).transaction(["projects", "designs"], "readwrite");
        await tx.objectStore("projects").delete(id);
        for await (const cursor of tx.objectStore("designs")) {
          if (cursor.value.projectId === id) await cursor.update({ ...cursor.value, projectId: null });
        }
        await tx.done;
      },
    },

    assets: {
      async add({ blob, ...details }) {
        const record = { ...details, id: createId(), createdAt: Date.now() };
        const file = await toStored(blob);
        await (await database()).add("assets", { ...record, file });
        return { ...record, blob };
      },
      async get(id) {
        const stored = await (await database()).get("assets", id);
        if (!stored) return null;
        const { file, ...details } = stored;
        return { ...details, blob: toBlob(file) };
      },
    },
  };
}
