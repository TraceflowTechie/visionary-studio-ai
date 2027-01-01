import { resizePage } from "./resize";
import { MAX_PAGES, type DesignDocument, type DesignElement, type ElementPatch, type Page } from "./schema";

export type StackMove = "forward" | "backward" | "front" | "back";

export type Command =
  | { type: "add-elements"; pageId: string; elements: DesignElement[] }
  | { type: "update-elements"; pageId: string; patches: Record<string, ElementPatch> }
  | { type: "remove-elements"; pageId: string; ids: string[] }
  | { type: "restack-elements"; pageId: string; ids: string[]; move: StackMove }
  /** index is the element's final position in the page's element array. */
  | { type: "move-element"; pageId: string; id: string; index: number }
  | { type: "update-page"; pageId: string; patch: Partial<Pick<Page, "background">> }
  | { type: "add-page"; page: Page; index: number }
  /** A design always keeps at least one page, so removing the last one does nothing. */
  | { type: "remove-page"; pageId: string }
  /** index is the page's final position. */
  | { type: "move-page"; pageId: string; index: number }
  | { type: "resize-pages"; pageIds: string[]; width: number; height: number; scaleContent: boolean }
  | { type: "rename-document"; name: string };

type PageListCommand = Extract<Command, { type: "add-page" | "remove-page" | "move-page" | "resize-pages" }>;

function applyToPages(pages: Page[], command: PageListCommand): Page[] {
  switch (command.type) {
    case "add-page":
      return pages.length < MAX_PAGES ? pages.toSpliced(command.index, 0, command.page) : pages;
    case "remove-page":
      return pages.length > 1 ? pages.filter((p) => p.id !== command.pageId) : pages;
    case "move-page": {
      const page = pages.find((p) => p.id === command.pageId);
      return page ? pages.filter((p) => p !== page).toSpliced(command.index, 0, page) : pages;
    }
    case "resize-pages":
      return pages.map((p) =>
        command.pageIds.includes(p.id) ? resizePage(p, command.width, command.height, command.scaleContent) : p,
      );
  }
}

function differs(element: DesignElement, patch: ElementPatch): boolean {
  return Object.entries(patch).some(([key, value]) => element[key as keyof DesignElement] !== value);
}

function restack(elements: DesignElement[], ids: Set<string>, move: StackMove): DesignElement[] {
  const picked = elements.filter((el) => ids.has(el.id));
  const rest = elements.filter((el) => !ids.has(el.id));
  if (move === "front") return [...rest, ...picked];
  if (move === "back") return [...picked, ...rest];

  // Each picked element passes one unpicked neighbour; a block of picked elements moves together.
  const result = [...elements];
  const step = move === "forward" ? 1 : -1;
  const start = move === "forward" ? result.length - 2 : 1;
  for (let i = start; i >= 0 && i < result.length; i -= step) {
    const current = result[i]!;
    const neighbour = result[i + step]!;
    if (ids.has(current.id) && !ids.has(neighbour.id)) {
      result[i] = neighbour;
      result[i + step] = current;
    }
  }
  return result;
}

function reduceElements(elements: DesignElement[], command: Command): DesignElement[] {
  switch (command.type) {
    case "add-elements":
      return command.elements.length ? [...elements, ...command.elements] : elements;
    case "update-elements":
      return elements.map((el) => {
        const patch = command.patches[el.id];
        // The caller is responsible for sending each element type only the properties it has.
        return patch && differs(el, patch) ? ({ ...el, ...patch } as DesignElement) : el;
      });
    case "remove-elements":
      return elements.filter((el) => !command.ids.includes(el.id));
    case "restack-elements":
      return restack(elements, new Set(command.ids), command.move);
    case "move-element": {
      const element = elements.find((el) => el.id === command.id);
      if (!element) return elements;
      const rest = elements.filter((el) => el !== element);
      rest.splice(command.index, 0, element);
      return rest;
    }
    default:
      return elements;
  }
}

/** Applies a command without mutating the document. Returns the same object if nothing changed. */
export function applyCommand(doc: DesignDocument, command: Command): DesignDocument {
  if (command.type === "rename-document") {
    const name = command.name.trim().slice(0, 200);
    return name && name !== doc.name ? { ...doc, name } : doc;
  }
  if (
    command.type === "add-page" ||
    command.type === "remove-page" ||
    command.type === "move-page" ||
    command.type === "resize-pages"
  ) {
    const pages = applyToPages(doc.pages, command);
    const changed = pages.length !== doc.pages.length || pages.some((p, i) => p !== doc.pages[i]);
    return changed ? { ...doc, pages } : doc;
  }
  const page = doc.pages.find((p) => p.id === command.pageId);
  if (!page) return doc;

  let next: Page = page;
  if (command.type === "update-page") {
    if (command.patch.background !== undefined && command.patch.background !== page.background) {
      next = { ...page, background: command.patch.background };
    }
  } else {
    const elements = reduceElements(page.elements, command);
    const changed =
      elements.length !== page.elements.length || elements.some((el, i) => el !== page.elements[i]);
    if (changed) next = { ...page, elements };
  }
  return next === page ? doc : { ...doc, pages: doc.pages.map((p) => (p === page ? next : p)) };
}
