"use client";
import { ChevronLeft, ChevronRight, CopyPlus, Ellipsis, Plus, Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { MAX_PAGES, type Page } from "@/modules/document";
import { renderPage } from "@/modules/rendering";
import { useEditor, useEditorStore } from "./context";

const PREVIEW_HEIGHT = 56;
const PREVIEW_MAX_WIDTH = 120;
const REDRAW_DELAY = 300;

/** Previews are drawn one at a time so that opening a long design does not freeze the editor. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  queue = queue.then(task).catch((error) => console.warn("Page preview could not be drawn", error));
}

function PagePreview({ page }: { page: Page }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const drawn = useRef<Page | null>(null);
  const fit = Math.min(PREVIEW_HEIGHT / page.height, PREVIEW_MAX_WIDTH / page.width);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || drawn.current === page) return;
    let current = true;
    // The first drawing is immediate; later ones wait for a pause in editing.
    const timer = setTimeout(
      () =>
        enqueue(async () => {
          if (!current) return;
          const image = await renderPage(page, { scale: fit * window.devicePixelRatio, missingImages: "placeholder" });
          const canvas = ref.current;
          if (!current || !canvas) return;
          canvas.width = image.width;
          canvas.height = image.height;
          canvas.getContext("2d")?.drawImage(image, 0, 0);
          drawn.current = page;
        }),
      drawn.current ? REDRAW_DELAY : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [page, visible, fit]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="bg-white shadow-[0_1px_3px_rgb(0_0_0/0.35)]"
      style={{ width: Math.max(4, page.width * fit), height: Math.max(4, page.height * fit) }}
    />
  );
}

const PageItem = memo(function PageItem({
  page,
  index,
  count,
  active,
  draggedRef,
}: {
  page: Page;
  index: number;
  count: number;
  active: boolean;
  draggedRef: { current: string | null };
}) {
  const store = useEditorStore();
  const button = useRef<HTMLButtonElement>(null);
  const [over, setOver] = useState(false);
  const label = `Page ${index + 1}`;
  const move = (to: number) => store.getState().run({ type: "move-page", pageId: page.id, index: to });

  useEffect(() => {
    if (active) button.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active, index]);

  return (
    <li
      data-testid="page"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", label);
        draggedRef.current = page.id;
      }}
      onDragEnd={() => {
        draggedRef.current = null;
      }}
      onDragOver={(event) => {
        if (!draggedRef.current) return;
        event.preventDefault();
        setOver(draggedRef.current !== page.id);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (!draggedRef.current) return;
        event.preventDefault();
        // The dragged page takes the place of the one it is dropped on.
        store.getState().run({ type: "move-page", pageId: draggedRef.current, index });
      }}
      className={`flex shrink-0 items-end rounded-md p-1.5 ${active ? "bg-accent-soft" : "hover:bg-raised"} ${over ? "outline-2 outline-accent" : ""}`}
    >
      <button
        ref={button}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className="flex flex-col items-center gap-1 rounded-sm"
        onClick={() => store.getState().goToPage(page.id)}
      >
        <PagePreview page={page} />
        <span className={`text-xs tabular-nums ${active ? "font-semibold" : "text-muted"}`}>{index + 1}</span>
      </button>
      <Menu
        trigger={
          <IconButton label={`Actions for page ${index + 1}`} className="ml-0.5 size-6">
            <Ellipsis />
          </IconButton>
        }
      >
        <MenuItem disabled={count >= MAX_PAGES} onSelect={() => store.getState().duplicatePage(page.id)}>
          <CopyPlus /> Duplicate page
        </MenuItem>
        <MenuItem disabled={index === 0} onSelect={() => move(index - 1)}>
          <ChevronLeft /> Move earlier
        </MenuItem>
        <MenuItem disabled={index === count - 1} onSelect={() => move(index + 1)}>
          <ChevronRight /> Move later
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger disabled={count === 1} onSelect={() => store.getState().run({ type: "remove-page", pageId: page.id })}>
          <Trash2 /> Delete page
        </MenuItem>
      </Menu>
    </li>
  );
});

export function PageStrip() {
  const store = useEditorStore();
  const pages = useEditor((s) => s.history.present.pages);
  const pageId = useEditor((s) => s.pageId);
  const draggedRef = useRef<string | null>(null);
  return (
    <nav aria-label="Pages" className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 py-1.5">
      <ol className="flex min-w-0 items-end gap-1 overflow-x-auto p-0.5">
        {pages.map((page, index) => (
          <PageItem
            key={page.id}
            page={page}
            index={index}
            count={pages.length}
            active={page.id === pageId}
            draggedRef={draggedRef}
          />
        ))}
      </ol>
      <Button size="sm" disabled={pages.length >= MAX_PAGES} onClick={() => store.getState().addPage()}>
        <Plus /> Add page
      </Button>
    </nav>
  );
}
