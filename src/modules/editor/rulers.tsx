"use client";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { MAX_GUIDES, type Guides } from "@/modules/document";
import { useEditor, useEditorStore } from "./context";
import { pageOf } from "./store";
import { trackPointer } from "./track-pointer";

type Axis = keyof Guides;
/** Thickness of the rulers on screen. */
const THICKNESS = 20;
const LINE = "#2f7fd1";

/** The smallest round step that leaves room for a label between ticks. */
function tickStep(zoom: number): number {
  const wanted = 60 / zoom;
  const power = 10 ** Math.floor(Math.log10(wanted));
  return power * ([1, 2, 5, 10].find((n) => n * power >= wanted) ?? 10);
}

function Ruler({ axis, zoom, pan, length, onPointerDown }: {
  axis: Axis;
  zoom: number;
  pan: number;
  length: number;
  onPointerDown: (event: ReactPointerEvent) => void;
}) {
  const across = axis === "x";
  const step = Math.max(1, tickStep(zoom));
  const ticks: number[] = [];
  for (let n = Math.ceil((THICKNESS - pan) / zoom / step); n * step * zoom + pan < length; n++) ticks.push(n * step);
  return (
    <svg
      aria-hidden="true"
      data-testid={`ruler-${axis}`}
      className={`absolute top-0 left-0 touch-none border-line bg-surface fill-muted stroke-muted text-[9px] select-none ${across ? "cursor-row-resize border-b" : "cursor-col-resize border-r"}`}
      width={across ? length : THICKNESS}
      height={across ? THICKNESS : length}
      onPointerDown={onPointerDown}
    >
      {ticks.map((tick) => {
        const at = Math.round(tick * zoom + pan) + 0.5;
        const mark = (offset: number, size: number) =>
          across
            ? { x1: offset, x2: offset, y1: THICKNESS, y2: THICKNESS - size }
            : { y1: offset, y2: offset, x1: THICKNESS, x2: THICKNESS - size };
        return (
          <g key={tick} transform={across ? `translate(${at} 0)` : `translate(0 ${at})`}>
            <line {...mark(0, 12)} />
            {[1, 2, 3, 4].map((n) => (
              <line key={n} {...mark((n * step * zoom) / 5, 4)} />
            ))}
            <text y={9} stroke="none" {...(across ? { x: 3 } : { x: -3, textAnchor: "end", transform: "rotate(-90)" })}>
              {tick}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Rulers along the top and left of the canvas. Dragging from one adds a guide; dragging a guide off the page removes it. */
export function Rulers({ interactive }: { interactive: boolean }) {
  const store = useEditorStore();
  const root = useRef<HTMLDivElement>(null);
  const page = useEditor(pageOf);
  const view = useEditor((s) => s.view);
  const viewport = useEditor((s) => s.viewport);
  /** The guide being dragged. The design changes only when it is dropped. */
  const [dragged, setDragged] = useState<{ axis: Axis; index: number; position: number } | null>(null);

  const limit = (axis: Axis) => (axis === "x" ? page.width : page.height);
  const change = (axis: Axis, index: number, position: number | null) => {
    const { guides } = pageOf(store.getState());
    const list = guides[axis].toSpliced(index, 1, ...(position === null ? [] : [position]));
    if (list.length <= MAX_GUIDES && list.join() !== guides[axis].join()) {
      store.getState().setGuides({ ...guides, [axis]: list });
    }
  };
  const start = (axis: Axis, index: number) => (event: ReactPointerEvent) => {
    if (event.button !== 0 || !interactive) return;
    event.stopPropagation();
    const box = root.current!.getBoundingClientRect();
    let position: number | null = null;
    trackPointer(
      event.pointerId,
      (e) => {
        const { zoom, panX, panY } = store.getState().view;
        position = Math.round(axis === "x" ? (e.clientX - box.left - panX) / zoom : (e.clientY - box.top - panY) / zoom);
        setDragged({ axis, index, position });
      },
      () => {
        setDragged(null);
        if (position !== null) change(axis, index, position >= 0 && position <= limit(axis) ? position : null);
      },
    );
  };

  const lines = (["x", "y"] as const).flatMap((axis) => {
    const list = page.guides[axis].map((position, index) => ({ axis, index, position }));
    if (dragged?.axis === axis) list[dragged.index] = dragged;
    return list;
  });
  return (
    <div ref={root} className="pointer-events-none absolute inset-0 overflow-hidden">
      {lines.map(({ axis, index, position }) => {
        const upright = axis === "x";
        const at = position * view.zoom + (upright ? view.panX : view.panY);
        return (
          <div
            key={`${axis}${index}`}
            role="slider"
            tabIndex={0}
            aria-label={upright ? "Vertical guide" : "Horizontal guide"}
            aria-orientation={upright ? "horizontal" : "vertical"}
            aria-valuemin={0}
            aria-valuemax={limit(axis)}
            aria-valuenow={position}
            data-testid="guide"
            className={`absolute flex touch-none justify-center outline-offset-0 ${interactive ? "pointer-events-auto" : ""} ${upright ? "inset-y-0 w-[7px] cursor-col-resize" : "inset-x-0 h-[7px] cursor-row-resize flex-col"}`}
            style={{ [upright ? "left" : "top"]: at - 3.5 }}
            onPointerDown={start(axis, index)}
            onKeyDown={(event) => {
              const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
              const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
              if (event.key === "Delete" || event.key === "Backspace") change(axis, index, null);
              else if (forward || back) {
                const next = position + (forward ? 1 : -1) * (event.shiftKey ? 10 : 1);
                change(axis, index, Math.max(0, Math.min(limit(axis), next)));
              } else return;
              // These keys would otherwise also act on the selected elements.
              event.stopPropagation();
              event.preventDefault();
            }}
          >
            <span className={upright ? "h-full w-px" : "h-px w-full"} style={{ background: LINE }} />
          </div>
        );
      })}
      <div className="pointer-events-auto">
        <Ruler axis="x" zoom={view.zoom} pan={view.panX} length={viewport.width} onPointerDown={start("y", page.guides.y.length)} />
        <Ruler axis="y" zoom={view.zoom} pan={view.panY} length={viewport.height} onPointerDown={start("x", page.guides.x.length)} />
        <div className="absolute top-0 left-0 size-5 border-r border-b border-line bg-surface" />
      </div>
      {dragged && (
        <span
          className="absolute rounded bg-ink px-1.5 py-0.5 text-xs text-surface tabular-nums"
          style={dragged.axis === "x" ? { left: dragged.position * view.zoom + view.panX + 8, top: 28 } : { top: dragged.position * view.zoom + view.panY + 8, left: 28 }}
        >
          {dragged.position}
        </span>
      )}
    </div>
  );
}
