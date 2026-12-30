import type { DesignElement } from "@/modules/document";
import { fontStack, fontStyle } from "./fonts";

export type NodeKind = "Rect" | "Ellipse" | "Line" | "Arrow" | "Text" | "Image";
export interface NodeDescription {
  kind: NodeKind;
  config: Record<string, unknown>;
}

function starPoints(width: number, height: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.5 : 0.2;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    points.push(width * (0.5 + radius * Math.cos(angle)), height * (0.5 + radius * Math.sin(angle)));
  }
  return points;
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
 * which is what keeps them identical.
 */
export function describeElement(el: DesignElement, image: ImageBitmap | null): NodeDescription {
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
      return image
        ? { kind: "Image", config: { image, width, height } }
        : { kind: "Rect", config: { width, height, fill: "#d9dedb" } };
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
