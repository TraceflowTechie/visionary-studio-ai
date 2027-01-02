import { z } from "zod";

export const CURRENT_SCHEMA_VERSION = 3;

export const PAGE_MIN = 16;
export const PAGE_MAX = 8000;
export const MAX_PAGES = 500;
export const MAX_GUIDES = 100;

const id = z.string().min(1).max(64);
const finite = z.number().min(-1e6).max(1e6);
const size = z.number().positive().max(1e6);
export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

/** Offsets and blur are in page units. The shadow falls in the same direction however the element is rotated. */
export const shadowSchema = z.object({
  color: colorSchema,
  opacity: z.number().min(0).max(1),
  blur: z.number().min(0).max(2000),
  offsetX: finite,
  offsetY: finite,
});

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
  /** Elements with the same value form a group. Groups have at least two members, next to each other in layer order. */
  groupId: id.nullable(),
  shadow: shadowSchema.nullable(),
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
  /** Runs from `fill` to this colour. 0 degrees is left to right, 90 is top to bottom. */
  gradient: z.object({ color: colorSchema, angle: z.number().min(0).max(360) }).nullable(),
  /** The outline lies outside the letters, so strokeWidth is how much it adds on each side. */
  stroke: colorSchema.nullable(),
  strokeWidth: z.number().min(0).max(500),
  /** 0 is straight. 100 bends the text upwards into almost a full circle, -100 downwards. Curved text is one line. */
  curve: z.number().min(-100).max(100),
});

export const IMAGE_FILTERS = ["none", "mono", "noir", "sepia", "warm", "cool", "vivid", "faded"] as const;
export const IMAGE_MASKS = ["none", "ellipse", "arch", "hexagon", "triangle", "star", "heart"] as const;

const fraction = z.number().min(0).max(1);
/** Allows for rounding when fractions are added up. */
const ROUNDING = 1e-6;
const cropSchema = z
  .object({ x: fraction, y: fraction, width: fraction.positive(), height: fraction.positive() })
  .refine((c) => c.x + c.width <= 1 + ROUNDING && c.y + c.height <= 1 + ROUNDING, { message: "Crop is outside the image" });
const adjustment = z.number().min(-100).max(100);

/** The stored asset is never changed: everything here is applied when the image is drawn. */
export const imageElementSchema = z.object({
  ...base,
  type: z.literal("image"),
  assetId: id,
  /** The part of the original image that shows, as fractions of its size, before flipping. */
  crop: cropSchema,
  flipX: z.boolean(),
  flipY: z.boolean(),
  mask: z.enum(IMAGE_MASKS),
  /** Used when there is no mask. */
  cornerRadius: z.number().min(0).max(4000),
  stroke: colorSchema.nullable(),
  strokeWidth: z.number().min(0).max(500),
  filter: z.enum(IMAGE_FILTERS),
  brightness: adjustment,
  contrast: adjustment,
  saturation: adjustment,
  blur: z.number().min(0).max(100),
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

const guideList = z.array(finite).max(MAX_GUIDES);

export const pageSchema = z.object({
  id,
  width: z.number().int().min(PAGE_MIN).max(PAGE_MAX),
  height: z.number().int().min(PAGE_MIN).max(PAGE_MAX),
  background: colorSchema,
  /** Lines that help with positioning: x holds vertical ones, y horizontal ones. Never exported. */
  guides: z.object({ x: guideList, y: guideList }),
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
export type ImageFilter = ImageElement["filter"];
export type ImageMask = ImageElement["mask"];
export type Shadow = z.infer<typeof shadowSchema>;
export type Guides = Page["guides"];
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type ShapeKind = ShapeElement["shape"];
export type LineElement = z.infer<typeof lineElementSchema>;
export type DesignElement = z.infer<typeof elementSchema>;
export type Page = z.infer<typeof pageSchema>;
export type DesignDocument = z.infer<typeof documentSchema>;

type AnyElementProps = Omit<TextElement, "type" | "fill" | "stroke"> &
  Omit<ImageElement, "type" | "stroke"> &
  Omit<ShapeElement, "type" | "fill" | "stroke"> &
  Omit<LineElement, "type" | "stroke"> & { fill: string | null; stroke: string | null };
/** Changes to an element. ID and type are fixed for its lifetime. */
export type ElementPatch = Partial<Omit<AnyElementProps, "id">>;
