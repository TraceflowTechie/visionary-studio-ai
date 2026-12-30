import { createIndexedDbStorage } from "./indexeddb";
import type { Storage } from "./types";

export * from "./types";

let storage: Storage | null = null;

/** The one place that decides where data lives. A cloud implementation would be swapped in here. */
export function getStorage(): Storage {
  storage ??= createIndexedDbStorage();
  return storage;
}
