import type { DesignDocument } from "@/modules/document";
import { ConflictError, NotFoundError, type DesignRepository } from "@/modules/storage";

/** "conflict" and "deleted" are final: saving stops so that nothing is overwritten. */
export type SaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict" | "deleted";

export interface Autosaver {
  /** Notes the latest document and saves it after a short pause. */
  update(document: DesignDocument): void;
  /** Saves now. Resolves to whether everything is stored. */
  flush(): Promise<boolean>;
  isDirty(): boolean;
}

export function createAutosaver(options: {
  document: DesignDocument;
  revision: number;
  /** True if the stored preview is out of date and should be redrawn. */
  needsThumbnail: boolean;
  repository: Pick<DesignRepository, "save" | "setThumbnail">;
  renderThumbnail: (document: DesignDocument) => Promise<Blob>;
  onStatus: (status: SaveStatus, error?: unknown) => void;
  delay?: number;
}): Autosaver {
  const { repository, renderThumbnail, onStatus, delay = 700 } = options;
  let latest = options.document;
  let stored = options.document;
  let revision = options.revision;
  let thumbnailStale = options.needsThumbnail;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;

  async function saveAll(): Promise<boolean> {
    while (latest !== stored) {
      const document = latest;
      onStatus("saving");
      try {
        revision = await repository.save(document, revision);
      } catch (error) {
        stopped = error instanceof ConflictError || error instanceof NotFoundError;
        onStatus(error instanceof ConflictError ? "conflict" : stopped ? "deleted" : "error", error);
        return false;
      }
      stored = document;
      thumbnailStale = true;
      onStatus(latest === stored ? "saved" : "unsaved");
    }
    if (thumbnailStale) {
      try {
        await repository.setThumbnail(stored.id, await renderThumbnail(stored), revision);
        thumbnailStale = false;
      } catch (error) {
        // The design itself is safe; the preview is redrawn after the next save.
        console.warn("Preview could not be updated", error);
      }
    }
    return latest === stored || saveAll();
  }

  async function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (stopped) return latest === stored;
    running ??= saveAll().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    flush,
    isDirty: () => latest !== stored,
    update(document) {
      if (document === latest) return;
      latest = document;
      if (stopped) return;
      onStatus("unsaved");
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
  };
}
