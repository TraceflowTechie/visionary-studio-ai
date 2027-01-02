import Konva from "konva";
import { rotate, type Point, type TextElement } from "@/modules/document";
import { fontStack, fontStyle } from "./fonts";

/** Settings for Konva's own text, which draws plain text and decides where every line breaks. */
export const plainTextConfig = (el: TextElement) => ({
  width: el.width,
  text: el.text,
  fontFamily: fontStack(el.fontFamily),
  fontSize: el.fontSize,
  fontStyle: fontStyle(el),
  textDecoration: el.underline ? "underline" : "",
  align: el.align,
  lineHeight: el.lineHeight,
  letterSpacing: el.letterSpacing,
  fill: el.fill,
});

export const isStyled = (el: TextElement) => el.curve !== 0 || el.gradient !== null || outlineWidth(el) > 0;
const outlineWidth = (el: TextElement) => (el.stroke ? el.strokeWidth : 0);

/** The bend, in degrees, at a curve of 100. Stopping short of a full circle keeps a gap between the ends. */
const MAX_BEND = 350;
/** Height of the line that Hindi letters hang from, as a share of the font size. */
const HEADLINE = 0.62;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
/**
 * Splits text into pieces that can be drawn separately without changing how they look. Hindi and
 * Tamil letters that merge into one shape (such as क्ष and ஸ்ரீ) must stay in one piece, and not
 * every browser's segmenter knows that.
 */
export function letterClusters(text: string): string[] {
  const clusters: string[] = [];
  for (const { segment } of graphemes.segment(text)) {
    const previous = clusters.at(-1) ?? "";
    const joins =
      (/\u094d[\u200c\u200d]?$/.test(previous) && /^[\u0900-\u097f]/.test(segment)) ||
      (/\u0b95\u0bcd$/.test(previous) && segment.startsWith("\u0bb7")) ||
      (/[\u0bb6\u0bb8]\u0bcd$/.test(previous) && segment.startsWith("\u0bb0"));
    if (joins) clusters[clusters.length - 1] += segment;
    else clusters.push(segment);
  }
  return clusters;
}

/** A piece of text. (x, y) is the start of its baseline, measured from `pivot` and turned about it by `angle` degrees. */
interface Piece {
  text: string;
  x: number;
  y: number;
  width: number;
  angle: number;
  pivot: Point;
}
interface Layout {
  width: number;
  height: number;
  pieces: Piece[];
}

let measuring: CanvasRenderingContext2D | null = null;
function measuringContext(el: TextElement): CanvasRenderingContext2D {
  measuring ??= document.createElement("canvas").getContext("2d")!;
  measuring.font = contextFont(el);
  return measuring;
}
const contextFont = (el: TextElement) => `${fontStyle(el)} ${el.fontSize}px ${fontStack(el.fontFamily)}`;

/** Distance from the top of a line to its baseline, worked out as Konva does. */
function baselineOf(el: TextElement): number {
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = measuringContext(el).measureText("M");
  return (fontBoundingBoxAscent - fontBoundingBoxDescent + el.lineHeight * el.fontSize) / 2;
}

function straightLayout(el: TextElement): Layout {
  const node = new Konva.Text(plainTextConfig(el));
  const lines = node.textArr;
  const height = node.height();
  node.destroy();
  const context = measuringContext(el);
  const baseline = baselineOf(el);
  const pieces: Piece[] = [];
  lines.forEach((line, index) => {
    const spare = el.width - line.width;
    let x = el.align === "right" ? spare : el.align === "center" ? spare / 2 : 0;
    const y = baseline + index * el.lineHeight * el.fontSize;
    const parts = el.letterSpacing === 0 ? [line.text] : letterClusters(line.text);
    for (const text of parts) {
      const width = context.measureText(text).width + el.letterSpacing;
      pieces.push({ text, x, y, width, angle: 0, pivot: { x: 0, y: 0 } });
      x += width;
    }
  });
  return { width: el.width, height, pieces };
}

function curvedLayout(el: TextElement): Layout {
  const context = measuringContext(el);
  const text = el.text.trim().replace(/\s+/g, " ") || " ";
  // Measuring from the start of the text each time keeps the spacing between particular pairs of letters.
  let read = "";
  let end = 0;
  const parts = letterClusters(text).map((cluster, index) => {
    const start = end;
    read += cluster;
    end = context.measureText(read).width + (index + 1) * el.letterSpacing;
    return { text: cluster, start, width: end - start };
  });
  const length = Math.max(1, end - el.letterSpacing);
  const bend = (el.curve / 100) * MAX_BEND;
  const radius = length / ((bend * Math.PI) / 180); // Negative when the text bends downwards.
  // Letters keep their spacing at this height above the baseline. For Hindi it is the headline, so it stays joined.
  const fixed = /[\u0900-\u097f]/.test(text) ? Math.min(HEADLINE * el.fontSize, Math.abs(radius) / 2) : 0;

  const above = baselineOf(el);
  const below = el.lineHeight * el.fontSize - above;
  const pieces: Piece[] = [];
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    const angle = ((part.start + part.width / 2) / length - 0.5) * bend;
    const y = fixed - radius;
    pieces.push({ text: part.text, x: -part.width / 2, y, width: part.width, angle, pivot: { x: 0, y: 0 } });
    for (const x of [-part.width / 2, part.width / 2]) {
      for (const edge of [y - above, y + below]) {
        const corner = rotate({ x, y: edge }, angle);
        left = Math.min(left, corner.x);
        right = Math.max(right, corner.x);
        top = Math.min(top, corner.y);
        bottom = Math.max(bottom, corner.y);
      }
    }
  }
  const pivot = { x: -left, y: -top };
  return { width: right - left, height: bottom - top, pieces: pieces.map((piece) => ({ ...piece, pivot })) };
}

/** The box a text needs. Straight text keeps its width unless the natural one, without line breaks, is asked for. */
export function measureText(el: TextElement, natural = false): { width: number; height: number } {
  if (el.curve !== 0) {
    const { width, height } = curvedLayout(el);
    return { width, height };
  }
  const config = plainTextConfig(el);
  const node = new Konva.Text(natural ? { ...config, width: undefined } : config);
  // The spare pixel stops rounding from wrapping the last word.
  const box = { width: natural ? Math.ceil(node.width()) + 1 : el.width, height: Math.max(1, node.height()) };
  node.destroy();
  return box;
}

/** The ends of a gradient line that just covers a box, as in CSS. */
function gradientLine(width: number, height: number, degrees: number): [Point, Point] {
  const direction = rotate({ x: 1, y: 0 }, degrees);
  const reach = (Math.abs(direction.x) * width + Math.abs(direction.y) * height) / 2;
  const end = (side: number) => ({
    x: width / 2 + direction.x * reach * side,
    y: height / 2 + direction.y * reach * side,
  });
  return [end(-1), end(1)];
}

/**
 * Settings for a Konva.Shape that draws text with an outline, gradient or curve. The whole outline is
 * drawn before any letter, so it never covers a neighbouring letter.
 */
export function styledTextConfig(el: TextElement): Record<string, unknown> {
  const layout = el.curve === 0 ? straightLayout(el) : curvedLayout(el);
  const outline = outlineWidth(el);
  const [from, to] = gradientLine(el.width, el.height, el.gradient?.angle ?? 0);

  const fillFor = (ctx: Konva.Context, piece: Piece) => {
    if (!el.gradient) return el.fill;
    // The gradient belongs to the whole text, so undo the turn of this piece.
    const local = (point: Point) => {
      const turned = rotate({ x: point.x - piece.pivot.x, y: point.y - piece.pivot.y }, -piece.angle);
      return [turned.x, turned.y] as const;
    };
    const gradient = ctx.createLinearGradient(...local(from), ...local(to));
    gradient.addColorStop(0, el.fill);
    gradient.addColorStop(1, el.gradient.color);
    return gradient;
  };
  // The same underline as Konva draws for plain text.
  const thickness = el.fontSize / 15;
  const underlineTop = Math.round(el.fontSize / 4) - thickness / 2;

  return {
    width: el.width,
    height: el.height,
    // As with pictures, a fill and a stroke make Konva compose the drawing before applying opacity and
    // shadow. The stroke width leaves room for the outline and for letters that reach outside the box.
    fill: "#000000",
    stroke: "#000000",
    strokeWidth: outline * 2 + el.fontSize,
    selfRectFunc: () => ({ x: 0, y: 0, width: el.width, height: el.height }),
    hitFunc: (ctx: Konva.Context, shape: Konva.Shape) => {
      ctx.beginPath();
      ctx.rect(0, 0, el.width, el.height);
      ctx.closePath();
      ctx.fillShape(shape);
    },
    sceneFunc: (ctx: Konva.Context) => {
      ctx.setAttr("font", contextFont(el));
      ctx.setAttr("textAlign", "left");
      ctx.setAttr("textBaseline", "alphabetic");
      ctx.setAttr("lineJoin", "round");
      const draw = (paint: (piece: Piece) => void) => {
        for (const piece of layout.pieces) {
          ctx.save();
          ctx.translate(piece.pivot.x, piece.pivot.y);
          ctx.rotate((piece.angle * Math.PI) / 180);
          paint(piece);
          ctx.restore();
        }
      };
      if (outline > 0) {
        draw((piece) => {
          ctx.setAttr("strokeStyle", el.stroke);
          ctx.setAttr("lineWidth", outline * 2);
          ctx.strokeText(piece.text, piece.x, piece.y);
          if (el.underline) {
            ctx.strokeRect(piece.x, piece.y + underlineTop, piece.width, thickness);
          }
        });
      }
      draw((piece) => {
        ctx.setAttr("fillStyle", fillFor(ctx, piece));
        ctx.fillText(piece.text, piece.x, piece.y);
        if (el.underline) ctx.fillRect(piece.x, piece.y + underlineTop, piece.width, thickness);
      });
    },
  };
}
