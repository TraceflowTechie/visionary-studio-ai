import { createStore, type StoreApi } from "zustand";
import { clamp } from "@/lib/utils";
import {
  alignUnits,
  amend,
  applyCommand,
  cloneElements,
  clonePage,
  createHistory,
  createPage,
  distributeUnits,
  endGroup,
  execute,
  redo,
  selectedUnits,
  undo,
  type Alignment,
  type Command,
  type DesignDocument,
  type DesignElement,
  type ElementPatch,
  type Guides,
  type History,
  type Page,
  type StackMove,
} from "@/modules/document";
import { createId } from "@/lib/id";
import { loadFonts, measureText } from "@/modules/rendering";
import type { Guide } from "./snapping";
import { fitText } from "./transform";

export const ZOOM_MIN = 0.02;
export const ZOOM_MAX = 8;

interface View {
  zoom: number;
  panX: number;
  panY: number;
}

export interface EditorState {
  history: History;
  /** The page being edited. */
  pageId: string;
  selection: string[];
  /** The text being typed in, or the image being cropped. */
  editingId: string | null;
  view: View;
  viewport: { width: number; height: number };
  /** While true, the page is refitted whenever the canvas area changes size. */
  fitted: boolean;
  snapping: boolean;
  /** Shows rulers and the page's guides, and lets elements snap to them. */
  rulers: boolean;
  /** Lines that show what the element being dragged has snapped to. */
  guides: Guide[];

  run(command: Command, group?: string): void;
  endGroup(): void;
  undo(): void;
  redo(): void;

  select(ids: string[]): void;
  add(elements: DesignElement[]): void;
  /** Changes selected, unlocked elements. The callback returns null for elements it does not apply to. */
  patchSelection(patch: (el: DesignElement) => ElementPatch | null, group?: string): void;
  patchElement(id: string, patch: ElementPatch, group?: string): void;
  removeSelection(): void;
  duplicateSelection(): void;
  restackSelection(move: StackMove): void;
  groupSelection(): void;
  ungroupSelection(): void;
  /** Lines selected elements up with each other, or with the page if asked or if only one thing is selected. */
  alignSelection(alignment: Alignment, toPage: boolean): void;
  distributeSelection(axis: "x" | "y"): void;
  setGuides(guides: Guides): void;

  goToPage(id: string): void;
  /** Adds a blank page after the current one, with the same size and background. */
  addPage(): void;
  duplicatePage(id: string): void;
  resizePages(pageIds: string[], width: number, height: number, scaleContent: boolean): void;

  startEditing(id: string): void;
  finishEditing(): void;

  setViewport(width: number, height: number): void;
  fit(): void;
  panBy(dx: number, dy: number): void;
  /** Zooms about a point on screen, by default the middle of the canvas area. */
  zoomTo(zoom: number, at?: { x: number; y: number }): void;
}

export type EditorStore = StoreApi<EditorState>;

export function pageOf({ history, pageId }: Pick<EditorState, "history" | "pageId">): Page {
  const { pages } = history.present;
  return pages.find((page) => page.id === pageId) ?? pages[0]!;
}

/** The page to show after an undo or redo: the one it changed, or the nearest one left if that is gone. */
function pageAfter(before: DesignDocument, after: DesignDocument, pageId: string): string {
  const old = new Map(before.pages.map((page) => [page.id, page]));
  const current = after.pages.find((page) => page.id === pageId);
  if (current && current !== old.get(pageId)) return pageId;
  const changed = after.pages.find((page) => page !== old.get(page.id));
  if (changed) return changed.id;
  if (current) return pageId;
  const index = before.pages.findIndex((page) => page.id === pageId);
  return after.pages[clamp(index, 0, after.pages.length - 1)]!.id;
}

export const selectedElements = (state: EditorState): DesignElement[] =>
  pageOf(state).elements.filter((el) => state.selection.includes(el.id));

function fitView(page: Page, viewport: EditorState["viewport"]): View {
  const margin = 40;
  const zoom = clamp(
    Math.min((viewport.width - margin * 2) / page.width, (viewport.height - margin * 2) / page.height),
    ZOOM_MIN,
    ZOOM_MAX,
  );
  return {
    zoom,
    panX: (viewport.width - page.width * zoom) / 2,
    panY: (viewport.height - page.height * zoom) / 2,
  };
}

export function createEditorStore(document: DesignDocument): EditorStore {
  return createStore<EditorState>()((set, get) => {
    const pageId = () => pageOf(get()).id;

    /** Fits the page again if it was fitted, or if it is not the size that was on screen. */
    const viewFor = (s: EditorState, next: Page): Partial<EditorState> => {
      const previous = pageOf(s);
      const sameSize = previous.width === next.width && previous.height === next.height;
      return s.fitted || !sameSize ? { fitted: true, view: fitView(next, s.viewport) } : {};
    };

    /** Moves to another history state, dropping references to elements that no longer exist. */
    const travel = (step: (history: History) => History, follow = false) => {
      const before = get().history.present;
      const history = step(get().history);
      if (history === get().history) return;
      const stillThere = history.present.pages.some((page) => page.id === get().pageId);
      const pageId =
        follow || !stillThere ? pageAfter(before, history.present, get().pageId) : get().pageId;
      const page = pageOf({ history, pageId });
      const ids = new Set(page.elements.map((el) => el.id));
      set((s) => ({
        ...(page.id !== s.pageId || page.width !== pageOf(s).width || page.height !== pageOf(s).height
          ? viewFor(s, page)
          : {}),
        history,
        pageId,
        selection: s.selection.filter((id) => ids.has(id)),
        editingId: s.editingId && ids.has(s.editingId) ? s.editingId : null,
      }));
    };

    /** Text measured before its font arrived may have the wrong height; correct it once fonts are ready. */
    const settleText = async (elementIds: string[]) => {
      const ids = new Set(elementIds);
      const { pages } = get().history.present;
      await loadFonts(pages.flatMap((page) => page.elements.filter((el) => ids.has(el.id))));
      // The user may have moved to another page, or edited, while the fonts were loading.
      for (const page of get().history.present.pages) {
        const patches: Record<string, ElementPatch> = {};
        for (const el of page.elements) {
          if (el.type !== "text" || !ids.has(el.id)) continue;
          const patch = fitText(el, { width: el.width }, measureText);
          const moved = Math.abs(patch.height! - el.height) + Math.abs(patch.width! - el.width);
          if (moved > 0.01) patches[el.id] = patch;
        }
        if (Object.keys(patches).length === 0) continue;
        const command: Command = { type: "update-elements", pageId: page.id, patches };
        if (applyCommand(get().history.present, command) !== get().history.present) {
          set((s) => ({ history: amend(s.history, command) }));
        }
      }
    };

    const patch = (
      elements: DesignElement[],
      make: (el: DesignElement) => ElementPatch | null,
      group?: string,
    ) => {
      const patches: Record<string, ElementPatch> = {};
      const texts: string[] = [];
      for (const el of elements) {
        const change = make(el);
        if (!change) continue;
        if (el.type === "text") texts.push(el.id);
        patches[el.id] = el.type === "text" ? fitText(el, change, measureText) : change;
      }
      get().run({ type: "update-elements", pageId: pageId(), patches }, group);
      if (texts.length) void settleText(texts);
    };

    const unlocked = () => selectedElements(get()).filter((el) => !el.locked);
    /** What aligning and spacing can move. A group with a locked member stays where it is. */
    const movableUnits = () =>
      selectedUnits(pageOf(get()).elements, get().selection).filter((unit) => unit.every((el) => !el.locked));

    return {
      history: createHistory(document),
      pageId: document.pages[0]!.id,
      selection: [],
      editingId: null,
      view: { zoom: 1, panX: 0, panY: 0 },
      viewport: { width: 0, height: 0 },
      fitted: true,
      snapping: true,
      // Guides that were saved should be there when the design is opened again.
      rulers: document.pages.some((page) => page.guides.x.length > 0 || page.guides.y.length > 0),
      guides: [],

      run: (command, group) => travel((history) => execute(history, command, group ?? null)),
      endGroup: () => set((s) => ({ history: endGroup(s.history) })),
      undo: () => travel(undo, true),
      redo: () => travel(redo, true),

      select(ids) {
        if (get().editingId && !ids.includes(get().editingId!)) get().finishEditing();
        set({ selection: ids });
      },
      add(elements) {
        get().run({ type: "add-elements", pageId: pageId(), elements });
        get().select(elements.map((el) => el.id));
        void settleText(elements.map((el) => el.id));
      },
      patchSelection: (make, group) => patch(unlocked(), make, group),
      patchElement: (id, change, group) =>
        patch(pageOf(get()).elements.filter((el) => el.id === id), () => change, group),
      removeSelection() {
        const ids = unlocked().map((el) => el.id);
        get().run({ type: "remove-elements", pageId: pageId(), ids });
      },
      duplicateSelection() {
        const page = pageOf(get());
        const offset = Math.round(Math.min(page.width, page.height) * 0.02);
        const copies = cloneElements(selectedElements(get()), offset).map((el) => ({ ...el, locked: false }));
        if (copies.length) get().add(copies);
      },
      restackSelection: (move) =>
        get().run({ type: "restack-elements", pageId: pageId(), ids: get().selection, move }),
      groupSelection() {
        if (selectedUnits(pageOf(get()).elements, get().selection).length < 2) return;
        get().run({ type: "group-elements", pageId: pageId(), ids: get().selection, groupId: createId() });
      },
      ungroupSelection: () =>
        get().run({ type: "group-elements", pageId: pageId(), ids: get().selection, groupId: null }),
      alignSelection(alignment, toPage) {
        const units = movableUnits();
        const { id, width, height } = pageOf(get());
        const box = toPage || units.length === 1 ? { x: 0, y: 0, width, height } : undefined;
        get().run({ type: "update-elements", pageId: id, patches: alignUnits(units, alignment, box) });
      },
      distributeSelection: (axis) =>
        get().run({ type: "update-elements", pageId: pageId(), patches: distributeUnits(movableUnits(), axis) }),
      setGuides: (guides) => get().run({ type: "update-page", pageId: pageId(), patch: { guides } }),

      goToPage(id) {
        const page = get().history.present.pages.find((p) => p.id === id);
        if (!page || id === get().pageId) return;
        get().finishEditing();
        get().endGroup();
        set((s) => ({ ...viewFor(s, page), pageId: id, selection: [], guides: [] }));
      },
      addPage() {
        const current = pageOf(get());
        const page = createPage(current.width, current.height, current.background);
        const index = get().history.present.pages.indexOf(current) + 1;
        get().run({ type: "add-page", page, index });
        get().goToPage(page.id);
      },
      duplicatePage(id) {
        get().finishEditing();
        const { pages } = get().history.present;
        const index = pages.findIndex((p) => p.id === id);
        if (index < 0) return;
        const page = clonePage(pages[index]!);
        get().run({ type: "add-page", page, index: index + 1 });
        get().goToPage(page.id);
      },
      resizePages(pageIds, width, height, scaleContent) {
        get().run({ type: "resize-pages", pageIds, width, height, scaleContent });
        const resized = get().history.present.pages.filter((p) => pageIds.includes(p.id));
        void settleText(resized.flatMap((p) => p.elements.map((el) => el.id)));
      },

      startEditing(id) {
        get().endGroup();
        set({ selection: [id], editingId: id });
      },
      finishEditing() {
        const id = get().editingId;
        if (!id) return;
        const el = pageOf(get()).elements.find((e) => e.id === id);
        if (el?.type === "text" && !el.text.trim()) {
          get().run({ type: "remove-elements", pageId: pageId(), ids: [id] }, `text:${id}`);
        }
        get().endGroup();
        set({ editingId: null });
      },

      setViewport(width, height) {
        set((s) => ({
          viewport: { width, height },
          view: s.fitted ? fitView(pageOf(s), { width, height }) : s.view,
        }));
      },
      fit: () => set((s) => ({ fitted: true, view: fitView(pageOf(s), s.viewport) })),
      panBy: (dx, dy) =>
        set((s) => ({ fitted: false, view: { ...s.view, panX: s.view.panX + dx, panY: s.view.panY + dy } })),
      zoomTo: (target, at) =>
        set(({ view, viewport }) => {
          const zoom = clamp(target, ZOOM_MIN, ZOOM_MAX);
          const { x, y } = at ?? { x: viewport.width / 2, y: viewport.height / 2 };
          const ratio = zoom / view.zoom;
          return {
            fitted: false,
            view: { zoom, panX: x - (x - view.panX) * ratio, panY: y - (y - view.panY) * ratio },
          };
        }),
    };
  });
}
