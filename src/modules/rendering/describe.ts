import type { DesignElement } from "@/modules/document";
import { fontStack, fontStyle } from "./fonts";
import { pictureConfig, starPoints } from "./picture";

export type NodeKind = "Rect" | "Ellipse" | "Line" | "Arrow" | "Text" | "Shape";
export interface NodeDescription {
  kind: NodeKind;
  config: Record<string, unknown>;
}

function shadowConfig({ shadow }: DesignElement) {
  return shadow
    ? {
        shadowColor: shadow.color,
        shadowOpacity: shadow.opacity,
        shadowBlur: shadow.blur,
        shadowOffsetX: shadow.offsetX,
        shadowOffsetY: shadow.offsetY,
      }
    : {};
}

/** Position of an element's group. Its children are drawn in a box from (0, 0) to (width, height). */
export function groupConfig(el: DesignElement) {
  return {
    x: el.x + el.width / 2,
    y: el.y + el.height / 2,
    offsetX: el.width / 2,
    offsetY: el.height / 2,
    rotation: el.rotation,
    opacity: el.opacity,
    visible: !el.hidden,
  };
}

/**
 * What to draw for an element. The editor and the exporter both draw from this description,
 * which is what keeps them identical. `scale` is the export's pixels per page unit, used to
 * process images at the detail needed.
 */
export function describeElement(el: DesignElement, image: ImageBitmap | null, scale?: number): NodeDescription {
  const { kind, config } = describeContent(el, image, scale);
  return { kind, config: { ...config, ...shadowConfig(el) } };
}

function describeContent(el: DesignElement, image: ImageBitmap | null, scale?: number): NodeDescription {
  const { width, height } = el;
  switch (el.type) {
    case "text":
      return {
        kind: "Text",
        config: {
          width,
          text: el.text,
          fontFamily: fontStack(el.fontFamily),
          fontSize: el.fontSize,
          fontStyle: fontStyle(el),
          textDecoration: el.underline ? "underline" : "",
          align: el.align,
          lineHeight: el.lineHeight,
          letterSpacing: el.letterSpacing,
          fill: el.fill,
        },
      };
    case "image":
      return { kind: "Shape", config: pictureConfig(el, image, scale) };
    case "line": {
      const head = el.strokeWidth * 3;
      return {
        kind: "Arrow",
        config: {
          points: [0, height / 2, width, height / 2],
          stroke: el.stroke,
          fill: el.stroke,
          strokeWidth: el.strokeWidth,
          pointerLength: head,
          pointerWidth: head,
          pointerAtBeginning: el.arrowStart,
          pointerAtEnding: el.arrowEnd,
          hitStrokeWidth: Math.max(height, el.strokeWidth),
        },
      };
    }
    case "shape": {
      const paint = {
        fill: el.fill ?? undefined,
        stroke: el.strokeWidth > 0 ? (el.stroke ?? undefined) : undefined,
        strokeWidth: el.strokeWidth,
      };
      switch (el.shape) {
        case "rectangle":
          return {
            kind: "Rect",
            config: { ...paint, width, height, cornerRadius: Math.min(el.cornerRadius, width / 2, height / 2) },
          };
        case "ellipse":
          return {
            kind: "Ellipse",
            config: { ...paint, x: width / 2, y: height / 2, radiusX: width / 2, radiusY: height / 2 },
          };
        case "triangle":
          return {
            kind: "Line",
            config: { ...paint, closed: true, points: [width / 2, 0, width, height, 0, height] },
          };
        case "star":
          return { kind: "Line", config: { ...paint, closed: true, points: starPoints(width, height) } };
      }
    }
  }
}
