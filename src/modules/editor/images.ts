import { toastError } from "@/components/ui/toast";
import { importImage } from "@/modules/assets";
import { createImage, type DesignElement } from "@/modules/document";
import { pageOf, type EditorStore } from "./store";

/** Validates, stores and places images. Files that are rejected are reported; the rest still go in. */
export async function addImages(store: EditorStore, files: File[]) {
  const elements: DesignElement[] = [];
  for (const file of files) {
    try {
      const asset = await importImage(file, file.name || "Image");
      elements.push(createImage(pageOf(store.getState()), asset));
    } catch (error) {
      toastError(error);
    }
  }
  if (elements.length) store.getState().add(elements);
}
