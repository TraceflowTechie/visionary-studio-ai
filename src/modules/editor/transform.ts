import { clamp } from "@/lib/utils";
import {
  lineBoxHeight,
  resizeFromTopLeft,
  type DesignElement,
  type ElementPatch,
  type TextElement,
} from "@/modules/document";

/** The box a text needs: at its own width, or at the width where no line has to wrap if `natural` is set. */
export type MeasureText = (el: TextElement, natural?: boolean) => { width: number; height: number };

const LAYOUT_KEYS = ["text", "fontFamily", "fontSize", "fontWeight", "italic", "lineHeight", "letterSpacing", "width", "curve"];

/** Completes a text change with the box the text now needs. Straight text keeps its top-left corner, curved text its centre. */
export function fitText(el: TextElement, patch: ElementPatch, measure: MeasureText): ElementPatch {
  if (!LAYOUT_KEYS.some((key) => key in patch)) return patch;
  const next = { ...el, ...patch } as TextElement;
  if (next.curve !== 0 || el.curve !== 0) {
    const { width, height } = measure(next, next.curve === 0 && el.curve !== 0);
    return {
      ...patch,
      x: next.x + (el.width - width) / 2,
      y: next.y + (el.height - height) / 2,
      width,
      height,
    };
  }
  const before = { x: next.x, y: next.y, width: el.width, height: el.height, rotation: next.rotation };
  return { ...patch, ...resizeFromTopLeft(before, next.width, measure(next).height) };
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
      patch.strokeWidth = clamp(el.strokeWidth * t.scaleX, 0, 500);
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
