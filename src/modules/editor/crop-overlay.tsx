"use client";
import type Konva from "konva";
import { Group, Rect, Shape } from "react-konva";
import {
  CROP_HANDLES,
  cropTo,
  dragCropHandle,
  moveCropWindow,
  rotate,
  uncroppedBox,
  type Box,
  type CropHandle,
  type ImageElement,
} from "@/modules/document";
import { groupConfig, pictureConfig } from "@/modules/rendering";
import { useEditorStore } from "./context";
import { trackPointer } from "./track-pointer";
import { useAssetImage } from "./use-asset-image";

const ACCENT = "#1f7a6d";
const CURSORS: Record<CropHandle, string> = {
  n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize",
  nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize",
};

const setCursor = (event: Konva.KonvaEventObject<PointerEvent>, cursor: string) => {
  const container = event.target.getStage()?.container();
  if (container) container.style.cursor = cursor;
};

/** Crop mode: the whole picture faintly, the part that is kept in full, and handles to change it. */
export function CropOverlay({ element, zoom }: { element: ImageElement; zoom: number }) {
  const store = useEditorStore();
  const image = useAssetImage(element.assetId);
  const full = uncroppedBox(element);
  const placement = { ...groupConfig(element), opacity: 1 };
  const size = 12 / zoom;

  const start = (event: Konva.KonvaEventObject<PointerEvent>, change: (window: Box, dx: number, dy: number) => Box) => {
    if (event.evt.button !== 0) return;
    event.cancelBubble = true;
    const origin = { x: event.evt.clientX, y: event.evt.clientY };
    const window = { x: 0, y: 0, width: element.width, height: element.height };
    store.getState().endGroup();
    trackPointer(
      event.evt.pointerId,
      (e) => {
        const delta = rotate({ x: (e.clientX - origin.x) / zoom, y: (e.clientY - origin.y) / zoom }, -element.rotation);
        // Always worked out from where the drag began, so rounding errors cannot build up.
        store.getState().patchElement(element.id, cropTo(element, change(window, delta.x, delta.y)), "crop");
      },
      () => store.getState().endGroup(),
    );
  };

  const handleAt = (handle: CropHandle) => ({
    x: handle.includes("w") ? 0 : handle.includes("e") ? element.width : element.width / 2,
    y: handle.includes("n") ? 0 : handle.includes("s") ? element.height : element.height / 2,
  });

  return (
    <Group {...placement}>
      <Shape
        {...pictureConfig(
          { ...element, ...full, crop: { x: 0, y: 0, width: 1, height: 1 }, mask: "none", cornerRadius: 0, stroke: null },
          image,
        )}
        x={full.x}
        y={full.y}
        opacity={0.35}
        listening={false}
      />
      <Shape {...pictureConfig(element, image)} listening={false} />
      <Rect
        width={element.width}
        height={element.height}
        fill="rgba(0,0,0,0)"
        stroke={ACCENT}
        strokeWidth={2 / zoom}
        onPointerEnter={(e) => setCursor(e, "move")}
        onPointerLeave={(e) => setCursor(e, "")}
        onPointerDown={(e) => start(e, (window, dx, dy) => moveCropWindow(window, full, dx, dy))}
      />
      {CROP_HANDLES.map((handle) => (
        <Rect
          key={handle}
          {...handleAt(handle)}
          offsetX={size / 2}
          offsetY={size / 2}
          width={size}
          height={size}
          cornerRadius={size / 2}
          fill="#ffffff"
          stroke={ACCENT}
          strokeWidth={2 / zoom}
          hitStrokeWidth={10 / zoom}
          onPointerEnter={(e) => setCursor(e, CURSORS[handle])}
          onPointerLeave={(e) => setCursor(e, "")}
          onPointerDown={(e) => start(e, (window, dx, dy) => dragCropHandle(window, full, handle, dx, dy, 16 / zoom))}
        />
      ))}
    </Group>
  );
}
