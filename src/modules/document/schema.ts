import { z } from "zod";

export const CURRENT_SCHEMA_VERSION = 1;

export const PAGE_MIN = 16;
export const PAGE_MAX = 8000;
export const MAX_PAGES = 500;

const id = z.string().min(1).max(64);
const finite = z.number().min(-1e6).max(1e6);
const size = z.number().positive().max(1e6);
export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

/**
 * x and y are the top-left corner of the element's box before rotation.
 * Rotation is in degrees, clockwise, about the centre of the box (as in CSS, SVG and PowerPoint).
 */
const base = {
  id,
  name: z.string().max(200),
  x: finite,
  y: finite,
  width: size,
  height: size,
  rotation: finite,
  opacity: z.number().min(0).max(1),
  locked: z.boolean(),
  hidden: z.boolean(),
};

export const textElementSchema = z.object({
  ...base,
  type: z.literal("text"),
  text: z.string().max(20_000),
  fontFamily: z.string().min(1).max(100),
  fontSize: z.number().min(1).max(4000),
  fontWeight: z.number().int().min(100).max(900),
  italic: z.boolean(),
  underline: z.boolean(),
  align: z.enum(["left", "center", "right"]),
  lineHeight: z.number().min(0.5).max(4),
  letterSpacing: z.number().min(-100).max(500),
  fill: colorSchema,
});

export const imageElementSchema = z.object({
  ...base,
  type: z.literal("image"),
  assetId: id,
});

export const shapeElementSchema = z.object({
  ...base,
  type: z.literal("shape"),
  shape: z.enum(["rectangle", "ellipse", "triangle", "star"]),
  fill: colorSchema.nullable(),
  stroke: colorSchema.nullable(),
  strokeWidth: z.number().min(0).max(500),
  cornerRadius: z.number().min(0).max(4000),
});

/** A line runs horizontally through the middle of its box; rotation gives it direction. */
export const lineElementSchema = z.object({
  ...base,
  type: z.literal("line"),
  stroke: colorSchema,
  strokeWidth: z.number().min(1).max(500),
  arrowStart: z.boolean(),
  arrowEnd: z.boolean(),
});

export const elementSchema = z.discriminatedUnion("type", [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema,
  lineElementSchema,
]);

export const pageSchema = z.object({
  id,
  width: z.number().int().min(PAGE_MIN).max(PAGE_MAX),
  height: z.number().int().min(PAGE_MIN).max(PAGE_MAX),
  background: colorSchema,
  /** Array order is layer order: the last element is on top. */
  elements: z.array(elementSchema).max(5000),
});

export const documentSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    id,
    name: z.string().min(1).max(200),
    pages: z.array(pageSchema).min(1).max(MAX_PAGES),
  })
  .refine(
    (doc) => {
      const ids = doc.pages.flatMap((page) => [page.id, ...page.elements.map((el) => el.id)]);
      return new Set(ids).size === ids.length;
    },
    { message: "Page and element IDs must be unique" },
  );

export type TextElement = z.infer<typeof textElementSchema>;
export type ImageElement = z.infer<typeof imageElementSchema>;
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type ShapeKind = ShapeElement["shape"];
export type LineElement = z.infer<typeof lineElementSchema>;
export type DesignElement = z.infer<typeof elementSchema>;
export type Page = z.infer<typeof pageSchema>;
export type DesignDocument = z.infer<typeof documentSchema>;

type AnyElementProps = Omit<TextElement, "type" | "fill"> &
  Omit<ImageElement, "type"> &
  Omit<ShapeElement, "type" | "fill" | "stroke"> &
  Omit<LineElement, "type" | "stroke"> & { fill: string | null; stroke: string | null };
/** Changes to an element. ID and type are fixed for its lifetime. */
export type ElementPatch = Partial<Omit<AnyElementProps, "id">>;
