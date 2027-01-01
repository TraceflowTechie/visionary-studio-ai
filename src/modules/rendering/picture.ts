import type Konva from "konva";
import type { ImageElement, ImageMask } from "@/modules/document";
import { pictureSource } from "./image-effects";

type Path = Pick<
  Konva.Context,
  "beginPath" | "closePath" | "moveTo" | "lineTo" | "arcTo" | "ellipse" | "bezierCurveTo" | "rect"
>;

export function starPoints(width: number, height: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.5 : 0.2;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    points.push(width * (0.5 + radius * Math.cos(angle)), height * (0.5 + radius * Math.sin(angle)));
  }
  return points;
}

function polygon(ctx: Path, points: number[]) {
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
}

/** Traces the outline that a picture is cut to. */
export function tracePath(ctx: Path, mask: ImageMask, w: number, h: number, cornerRadius: number) {
  ctx.beginPath();
  switch (mask) {
    case "none": {
      const r = Math.min(cornerRadius, w / 2, h / 2);
      if (r <= 0) {
        ctx.rect(0, 0, w, h);
        break;
      }
      ctx.moveTo(r, 0);
      ctx.arcTo(w, 0, w, h, r);
      ctx.arcTo(w, h, 0, h, r);
      ctx.arcTo(0, h, 0, 0, r);
      ctx.arcTo(0, 0, w, 0, r);
      break;
    }
    case "ellipse":
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "triangle":
      polygon(ctx, [w / 2, 0, w, h, 0, h]);
      break;
    case "star":
      polygon(ctx, starPoints(w, h));
      break;
    case "hexagon":
      polygon(ctx, [w / 4, 0, (w * 3) / 4, 0, w, h / 2, (w * 3) / 4, h, w / 4, h, 0, h / 2]);
      break;
    case "arch": {
      const r = Math.min(w / 2, h);
      ctx.moveTo(0, h);
      ctx.lineTo(0, r);
      ctx.ellipse(w / 2, r, w / 2, r, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(w, h);
      break;
    }
    case "heart":
      ctx.moveTo(w / 2, h);
      ctx.bezierCurveTo(w * 0.15, h * 0.72, 0, h * 0.52, 0, h * 0.28);
      ctx.bezierCurveTo(0, -h * 0.07, w * 0.4, -h * 0.1, w / 2, h * 0.2);
      ctx.bezierCurveTo(w * 0.6, -h * 0.1, w, -h * 0.07, w, h * 0.28);
      ctx.bezierCurveTo(w, h * 0.52, w * 0.85, h * 0.72, w / 2, h);
      break;
  }
  ctx.closePath();
}

/**
 * Settings for a Konva.Shape that draws the picture, its mask and its border as one piece,
 * so that opacity and shadow apply to the finished result. `scale` is set when exporting.
 */
export function pictureConfig(el: ImageElement, image: ImageBitmap | null, scale?: number): Record<string, unknown> {
  const { width, height, mask, cornerRadius, flipX, flipY } = el;
  const border = el.stroke !== null && el.strokeWidth > 0;
  return {
    width,
    height,
    // Having both a fill and a stroke is what makes Konva compose the drawing before applying
    // opacity and shadow. The drawing function below sets its own colours.
    fill: "#000000",
    stroke: "#000000",
    strokeWidth: border ? el.strokeWidth : 1,
    lineJoin: "round",
    selfRectFunc: () => ({ x: 0, y: 0, width, height }),
    hitFunc: (ctx: Konva.Context, shape: Konva.Shape) => {
      tracePath(ctx, mask, width, height, cornerRadius);
      ctx.fillShape(shape);
    },
    sceneFunc: (ctx: Konva.Context) => {
      const cut = mask !== "none" || cornerRadius > 0;
      ctx.save();
      if (cut) {
        tracePath(ctx, mask, width, height, cornerRadius);
        ctx.clip();
      }
      if (!image) {
        ctx.setAttr("fillStyle", "#d9dedb");
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.translate(flipX ? width : 0, flipY ? height : 0);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.setAttr("imageSmoothingQuality", "high");
        const part = pictureSource(image, el, scale && width * scale);
        ctx.drawImage(part.source, part.x, part.y, part.width, part.height, 0, 0, width, height);
      }
      ctx.restore();
      if (border) {
        tracePath(ctx, mask, width, height, cornerRadius);
        ctx.setAttr("lineJoin", "round");
        ctx.setAttr("strokeStyle", el.stroke);
        ctx.setAttr("lineWidth", el.strokeWidth);
        ctx.stroke();
      }
    },
  };
}
