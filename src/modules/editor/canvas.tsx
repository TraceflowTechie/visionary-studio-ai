"use client";
import type Konva from "konva";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Group, Layer, Line, Rect, Stage, Transformer } from "react-konva";
import { useStore } from "zustand";
import { boundsOf, clickTarget, intersects, unionOf, type Box, type ElementPatch } from "@/modules/document";
import { measureText } from "@/modules/rendering";
import { useEditorStore } from "./context";
import { CropOverlay } from "./crop-overlay";
import { ElementNode, isEditable } from "./element-node";
import { addImages } from "./images";
import { Rulers } from "./rulers";
import { snapBox } from "./snapping";
import { pageOf } from "./store";
import { TextOverlay } from "./text-overlay";
import { trackPointer } from "./track-pointer";
import { transformElement } from "./transform";

const ACCENT = "#1f7a6d";
const GUIDE = "#d1366b";
const SNAP_DISTANCE = 6;
const DRAG_DISTANCE = 3;
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];
const SIDES = ["middle-left", "middle-right"];

export function Canvas() {
  const store = useEditorStore();
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const transformer = useRef<Konva.Transformer>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [fontEpoch, setFontEpoch] = useState(0);

  const page = useStore(store, pageOf);
  const { view, viewport, selection, editingId, guides, rulers } = useStore(store);
  const { zoom, panX, panY } = view;

  const selected = useMemo(
    () => page.elements.filter((el) => selection.includes(el.id) && !el.hidden),
    [page, selection],
  );
  const editing = page.elements.find((el) => el.id === editingId);

  useEffect(() => {
    const node = container.current!;
    const observer = new ResizeObserver(() => store.getState().setViewport(node.clientWidth, node.clientHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, [store]);

  useEffect(() => {
    const redraw = () => setFontEpoch((n) => n + 1);
    document.fonts.addEventListener("loadingdone", redraw);
    return () => document.fonts.removeEventListener("loadingdone", redraw);
  }, []);

  useEffect(() => {
    // A button keeps focus after a mouse click. Space should then pan, not press it again,
    // but it must still press a button that was reached with the keyboard.
    const ownsSpace = (target: EventTarget | null) =>
      target instanceof Element &&
      (target.closest("input, textarea, select, [role=dialog], [role=menu]") !== null ||
        (target.closest("button, a") ?? clicked) !== clicked);
    let clicked: Element | null = null;
    let held = false;
    const onPointer = (event: PointerEvent) => {
      clicked = event.target instanceof Element ? event.target.closest("button, a") : null;
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target !== clicked) clicked = null;
    };
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || (!held && ownsSpace(event.target))) return;
      event.preventDefault();
      held = true;
      setSpaceHeld(true);
    };
    const release = (event: Event) => {
      if (event.type !== "blur" && (event as KeyboardEvent).code !== "Space") return;
      if (held) event.preventDefault();
      held = false;
      setSpaceHeld(false);
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", release);
    };
  }, []);

  // React attaches wheel listeners as passive, which cannot stop the browser from zooming the whole page.
  useEffect(() => {
    const node = container.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const state = store.getState();
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        const box = node.getBoundingClientRect();
        const at = { x: event.clientX - box.left, y: event.clientY - box.top };
        const delta = Math.max(-60, Math.min(60, event.deltaY * unit));
        state.zoomTo(state.view.zoom * Math.exp(-delta * 0.005), at);
      } else if (event.shiftKey && !event.deltaX) state.panBy(-event.deltaY * unit, 0);
      else state.panBy(-event.deltaX * unit, -event.deltaY * unit);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [store]);

  // Attach the handles to the selected nodes, then keep them in step with every change.
  const selectedIds = selected.map((el) => el.id).join(" ");
  useEffect(() => {
    const ids = selectedIds ? selectedIds.split(" ") : [];
    transformer.current?.nodes(ids.flatMap((id) => stage.current?.findOne(`#${id}`) ?? []));
  }, [selectedIds]);
  useEffect(() => {
    transformer.current?.forceUpdate();
  }, [selected, view, viewport]);

  const startPan = (event: PointerEvent) => {
    let last = { x: event.clientX, y: event.clientY };
    trackPointer(
      event.pointerId,
      (e) => {
        store.getState().panBy(e.clientX - last.x, e.clientY - last.y);
        last = { x: e.clientX, y: e.clientY };
      },
      () => {},
    );
  };

  const startDrag = useCallback(
    (event: PointerEvent, onClick: () => void) => {
      const state = store.getState();
      const { id: pageId, elements, width, height, guides: lines } = pageOf(state);
      const moving = elements.filter((el) => state.selection.includes(el.id) && !el.locked);
      const start = unionOf(moving.map(boundsOf));
      const targets: Box[] = [
        { x: 0, y: 0, width, height },
        ...elements.filter((el) => !el.hidden && !state.selection.includes(el.id)).map(boundsOf),
      ];
      let dragging = false;
      trackPointer(
        event.pointerId,
        (e) => {
          const screen = { x: e.clientX - event.clientX, y: e.clientY - event.clientY };
          if (!dragging && Math.hypot(screen.x, screen.y) < DRAG_DISTANCE) return;
          dragging = true;
          if (!start) return;
          const current = store.getState();
          let dx = screen.x / current.view.zoom;
          let dy = screen.y / current.view.zoom;
          if (e.shiftKey) {
            if (Math.abs(dx) > Math.abs(dy)) dy = 0;
            else dx = 0;
          }
          let guides: ReturnType<typeof snapBox>["guides"] = [];
          if (current.snapping && !e.altKey) {
            const snap = snapBox(
              { ...start, x: start.x + dx, y: start.y + dy },
              targets,
              SNAP_DISTANCE / current.view.zoom,
              current.rulers ? lines : undefined,
            );
            dx += snap.dx;
            dy += snap.dy;
            guides = snap.guides;
          }
          store.setState({ guides });
          const patches: Record<string, ElementPatch> = {};
          for (const el of moving) patches[el.id] = { x: el.x + dx, y: el.y + dy };
          current.run({ type: "update-elements", pageId, patches }, "drag");
        },
        () => {
          store.setState({ guides: [] });
          store.getState().endGroup();
          if (!dragging) onClick();
        },
      );
    },
    [store],
  );

  const onElementPointerDown = useCallback(
    (id: string, { evt }: Konva.KonvaEventObject<PointerEvent>) => {
      if (evt.button !== 0 || spaceHeld) return;
      const state = store.getState();
      const already = state.selection.includes(id);
      const ids = clickTarget(pageOf(state).elements, state.selection, id);
      if (evt.shiftKey) {
        const others = state.selection.filter((s) => !ids.includes(s));
        state.select(already ? others : [...others, ...ids]);
        if (already) return;
      } else if (!already) state.select(ids);
      state.endGroup();
      // A plain click on one of several selected elements picks just that one, or its group.
      const { selection: pressed } = store.getState();
      startDrag(evt, () => {
        // A double-click is reported before this and may already have picked something else.
        const unchanged = store.getState().selection === pressed;
        if (!evt.shiftKey && unchanged) store.getState().select(ids);
      });
    },
    [store, spaceHeld, startDrag],
  );
  const onDoubleClick = useCallback(
    (id: string) => {
      const state = store.getState();
      const { elements } = pageOf(state);
      const element = elements.find((el) => el.id === id)!;
      // In a group, the first double-click picks the element and the next one edits it.
      if (clickTarget(elements, state.selection, id).length > 1) state.select([id]);
      else if (isEditable(element)) state.startEditing(id);
    },
    [store],
  );

  const startMarquee = (event: PointerEvent) => {
    const state = store.getState();
    const keep = event.shiftKey ? state.selection : [];
    state.select(keep);
    const origin = container.current!.getBoundingClientRect();
    const toPage = (e: PointerEvent) => {
      const { view: v } = store.getState();
      return { x: (e.clientX - origin.left - v.panX) / v.zoom, y: (e.clientY - origin.top - v.panY) / v.zoom };
    };
    const from = toPage(event);
    trackPointer(
      event.pointerId,
      (e) => {
        const to = toPage(e);
        const box = {
          x: Math.min(from.x, to.x),
          y: Math.min(from.y, to.y),
          width: Math.abs(to.x - from.x),
          height: Math.abs(to.y - from.y),
        };
        setMarquee(box);
        const { elements } = pageOf(store.getState());
        const hit = elements
          .filter((el) => !el.hidden && !el.locked && intersects(boundsOf(el), box))
          .flatMap((el) => clickTarget(elements, [], el.id));
        store.getState().select([...new Set([...keep, ...hit])]);
      },
      () => setMarquee(null),
    );
  };

  const onStagePointerDown = ({ evt, target }: Konva.KonvaEventObject<PointerEvent>) => {
    // Finishes any text or number being typed elsewhere in the editor.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (evt.button === 1 || (evt.button === 0 && spaceHeld)) {
      evt.preventDefault();
      startPan(evt);
    } else if (evt.button === 0 && (target === stage.current || target.name() === "page")) startMarquee(evt);
  };

  const onTransform = ({ target }: Konva.KonvaEventObject<Event>) => {
    const tr = transformer.current!;
    // Konva reports each change once for every selected node, after changing them all. Once is enough,
    // and the later reports would find the scales already reset.
    if (target !== tr.nodes()[0]) return;
    const anchor = tr.getActiveAnchor();
    const patches: Record<string, ElementPatch> = {};
    for (const node of tr.nodes()) {
      const el = page.elements.find((e) => e.id === node.id());
      if (!el) continue;
      patches[el.id] = transformElement(
        el,
        {
          centerX: node.x(),
          centerY: node.y(),
          scaleX: Math.abs(node.scaleX()),
          scaleY: Math.abs(node.scaleY()),
          rotation: node.rotation(),
        },
        anchor,
        measureText,
      );
      node.setAttrs({ scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 });
    }
    store.getState().run({ type: "update-elements", pageId: page.id, patches }, "transform");
  };

  const locked = selected.some((el) => el.locked);
  const only = selected.length === 1 ? selected[0]! : null;
  const anchors = locked
    ? []
    : only?.type === "shape"
      ? undefined
      : only?.type === "line"
        ? SIDES
        : only?.type === "text" && only.curve === 0
          ? [...CORNERS, ...SIDES]
          : CORNERS;
  const px = 1 / zoom;

  return (
    <div
      ref={container}
      role="region"
      aria-label="Design canvas"
      data-testid="canvas"
      data-view={`${zoom},${panX},${panY}`}
      className={`relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden bg-desk ${spaceHeld ? "cursor-grab" : ""}`}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void addImages(store, [...event.dataTransfer.files]);
      }}
    >
      <Stage ref={stage} width={viewport.width} height={viewport.height} onPointerDown={onStagePointerDown}>
        <Layer>
          <Group
            x={panX}
            y={panY}
            scaleX={zoom}
            scaleY={zoom}
            clipX={0}
            clipY={0}
            clipWidth={page.width}
            clipHeight={page.height}
          >
            <Rect name="page" width={page.width} height={page.height} fill={page.background} />
            {page.elements.map((element) => (
              <ElementNode
                key={element.id}
                element={element}
                editing={element.id === editingId}
                fontEpoch={element.type === "text" ? fontEpoch : 0}
                onPointerDown={onElementPointerDown}
                onDoubleClick={onDoubleClick}
              />
            ))}
          </Group>
        </Layer>
        <Layer>
          <Transformer
            ref={transformer}
            ignoreStroke
            visible={editing?.type !== "image"}
            flipEnabled={false}
            enabledAnchors={anchors}
            resizeEnabled={!locked && !editing}
            rotateEnabled={!locked && !editing}
            rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
            rotateAnchorOffset={28}
            anchorSize={11}
            anchorCornerRadius={2}
            anchorStroke={ACCENT}
            anchorFill="#ffffff"
            borderStroke={ACCENT}
            borderDash={locked ? [4, 4] : undefined}
            boundBoxFunc={(before, after) =>
              (Math.abs(after.width) < 6 && Math.abs(after.width) < Math.abs(before.width)) ||
              (Math.abs(after.height) < 6 && Math.abs(after.height) < Math.abs(before.height))
                ? before
                : after
            }
            onTransformStart={() => store.getState().endGroup()}
            onTransform={onTransform}
            onTransformEnd={() => store.getState().endGroup()}
          />
          <Group x={panX} y={panY} scaleX={zoom} scaleY={zoom} listening={false}>
            {guides.map((g) => (
              <Line
                key={g.axis}
                points={g.axis === "x" ? [g.position, 0, g.position, page.height] : [0, g.position, page.width, g.position]}
                stroke={GUIDE}
                strokeWidth={px}
              />
            ))}
            {marquee && <Rect {...marquee} stroke={ACCENT} strokeWidth={px} fill="rgba(31,122,109,0.12)" />}
          </Group>
          {editing?.type === "image" && (
            <Group x={panX} y={panY} scaleX={zoom} scaleY={zoom}>
              <CropOverlay element={editing} zoom={zoom} />
            </Group>
          )}
        </Layer>
      </Stage>
      {rulers && <Rulers interactive={!spaceHeld && !editing} />}
      {editing?.type === "text" && <TextOverlay key={editing.id} element={editing} />}
    </div>
  );
}
