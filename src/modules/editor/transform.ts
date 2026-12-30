import { clamp } from "@/lib/utils";
import {
  lineBoxHeight,
  resizeFromTopLeft,
  type DesignElement,
  type ElementPatch,
  type TextElement,
} from "@/modules/document";

export type MeasureText = (el: TextElement) => number;

const LAYOUT_KEYS = ["text", "fontFamily", "fontSize", "fontWeight", "italic", "lineHeight", "letterSpacing", "width"];

/** Completes a text change with the height the text now needs, keeping its top-left corner in place. */
export function fitText(el: TextElement, patch: ElementPatch, measure: MeasureText): ElementPatch {
  if (!LAYOUT_KEYS.some((key) => key in patch)) return patch;
  const next = { ...el, ...patch } as TextElement;
  const before = { x: next.x, y: next.y, width: el.width, height: el.height, rotation: next.rotation };
  return { ...patch, ...resizeFromTopLeft(before, next.width, measure(next)) };
}

export interface NodeTransform {
  /** Centre of the element on the page. */
  centerX: number;
  centerY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

/** Turns a resize or rotation on the canvas into a change to the element itself; nothing stays "scaled". */
export function transformElement(
  el: DesignElement,
  t: NodeTransform,
  anchor: string | null,
  measure: MeasureText,
): ElementPatch {
  const place = (width: number, height: number) => ({
    x: t.centerX - width / 2,
    y: t.centerY - height / 2,
    width,
    height,
    rotation: t.rotation,
  });
  const sideways = anchor === "middle-left" || anchor === "middle-right";
  const width = Math.max(1, el.width * t.scaleX);

  if (el.type === "text") {
    const box = place(width, el.height * (sideways ? 1 : t.scaleY));
    const patch: ElementPatch = { width };
    if (!sideways) {
      patch.fontSize = clamp(el.fontSize * t.scaleX, 1, 4000);
      patch.letterSpacing = clamp(el.letterSpacing * t.scaleX, -100, 500);
    }
    return { rotation: t.rotation, ...fitText({ ...el, ...box }, patch, measure) };
  }
  if (el.type === "line") {
    if (sideways) return place(width, el.height);
    const strokeWidth = clamp(el.strokeWidth * t.scaleX, 1, 500);
    return { ...place(width, lineBoxHeight(strokeWidth)), strokeWidth };
  }
  return place(width, Math.max(1, el.height * t.scaleY));
}
