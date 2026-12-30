export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  width: number;
  height: number;
}
export interface RotatedBox extends Box {
  rotation: number;
}

export function rotate(point: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

/** The upright rectangle that encloses a rotated box. */
export function boundsOf(box: RotatedBox): Box {
  const radians = (box.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = box.width * cos + box.height * sin;
  const height = box.width * sin + box.height * cos;
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

export function unionOf(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  };
}

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Resizes a box so that its top-left corner stays put on the page, even when the box is rotated. */
export function resizeFromTopLeft(box: RotatedBox, width: number, height: number): Box {
  const cornerBefore = rotate({ x: -box.width / 2, y: -box.height / 2 }, box.rotation);
  const cornerAfter = rotate({ x: -width / 2, y: -height / 2 }, box.rotation);
  const centre = {
    x: box.x + box.width / 2 + cornerBefore.x - cornerAfter.x,
    y: box.y + box.height / 2 + cornerBefore.y - cornerAfter.y,
  };
  return { x: centre.x - width / 2, y: centre.y - height / 2, width, height };
}
