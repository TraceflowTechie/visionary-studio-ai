import { useEffect } from "react";
import { z } from "zod";
import { cloneElements, elementSchema, type DesignElement } from "@/modules/document";
import { useEditorStore } from "./context";
import { isEditable } from "./element-node";
import { addImages } from "./images";
import { pageOf, selectedElements } from "./store";

const clipboardSchema = z.object({
  type: z.literal("visionary-studio-elements"),
  elements: z.array(elementSchema).min(1).max(5000),
});

function readElements(text: string): DesignElement[] | null {
  try {
    return clipboardSchema.parse(JSON.parse(text)).elements;
  } catch {
    return null; // Ordinary text copied from somewhere else.
  }
}
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const within = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;
const isTyping = (target: EventTarget | null) =>
  within(target, "input, textarea, select, [role=dialog], [role=menu]");

export function useShortcuts() {
  const store = useEditorStore();
  useEffect(() => {
    let pasteCount = 0;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const state = store.getState();
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const arrow = ARROWS[event.key];
      let handled = true;

      if (command && key === "z") (event.shiftKey ? state.redo : state.undo)();
      else if (command && key === "y") state.redo();
      else if (command && key === "a") {
        state.select(pageOf(state).elements.filter((el) => !el.locked && !el.hidden).map((el) => el.id));
      } else if (command && key === "d") state.duplicateSelection();
      else if (command && key === "g") (event.shiftKey ? state.ungroupSelection : state.groupSelection)();
      else if (command && event.code === "BracketRight") state.restackSelection(event.altKey ? "front" : "forward");
      else if (command && event.code === "BracketLeft") state.restackSelection(event.altKey ? "back" : "backward");
      else if (command && (key === "=" || key === "+")) state.zoomTo(state.view.zoom * 1.25);
      else if (command && key === "-") state.zoomTo(state.view.zoom / 1.25);
      else if (command && key === "0") state.fit();
      else if (command) handled = false;
      else if (event.shiftKey && key === "r") store.setState({ rulers: !state.rulers });
      else if (key === "delete" || key === "backspace") state.removeSelection();
      else if (key === "escape") {
        if (state.editingId) state.finishEditing();
        else state.select([]);
      } else if (key === "pageup" || key === "pagedown") {
        const { pages } = state.history.present;
        const next = pages[pages.indexOf(pageOf(state)) + (key === "pageup" ? -1 : 1)];
        if (next) state.goToPage(next.id);
      }
      else if (arrow && state.selection.length) {
        const step = event.shiftKey ? 10 : 1;
        state.patchSelection((el) => ({ x: el.x + arrow[0] * step, y: el.y + arrow[1] * step }), "nudge");
      } else if (key === "enter" && !within(event.target, "button, a")) {
        const [el, ...others] = selectedElements(state);
        if (state.editingId) state.finishEditing();
        else if (el && isEditable(el) && others.length === 0) state.startEditing(el.id);
      } else handled = false;

      if (handled) event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (ARROWS[event.key]) store.getState().endGroup();
    };

    // Elements travel on the system clipboard, so the most recent copy always wins, across tabs too.
    // They go as plain text because Firefox and Safari can drop custom formats.
    const onCopy = (event: ClipboardEvent) => {
      if (isTyping(event.target) || !event.clipboardData) return;
      const elements = selectedElements(store.getState());
      if (elements.length === 0) return;
      event.clipboardData.setData("text/plain", JSON.stringify({ type: "visionary-studio-elements", elements }));
      event.preventDefault();
      pasteCount = 0;
      if (event.type === "cut") store.getState().removeSelection();
    };
    const onPaste = (event: ClipboardEvent) => {
      if (isTyping(event.target) || !event.clipboardData) return;
      const elements = readElements(event.clipboardData.getData("text/plain"));
      if (elements) {
        event.preventDefault();
        pasteCount += 1;
        const { width, height } = pageOf(store.getState());
        const offset = Math.round(Math.min(width, height) * 0.02) * pasteCount;
        store.getState().add(cloneElements(elements, offset).map((el) => ({ ...el, locked: false })));
      } else if (event.clipboardData.files.length) {
        event.preventDefault();
        void addImages(store, [...event.clipboardData.files]);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [store]);
}
