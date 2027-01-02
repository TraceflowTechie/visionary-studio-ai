import { boundsOf, unionOf, type Box } from "./geometry";
import type { DesignElement, ElementPatch } from "./schema";

export type Alignment = "left" | "centre" | "right" | "top" | "middle" | "bottom";
type Patches = Record<string, ElementPatch>;

const boxOf = (unit: DesignElement[]) => unionOf(unit.map(boundsOf))!;

function shift(patches: Patches, unit: DesignElement[], dx: number, dy: number) {
  for (const el of unit) patches[el.id] = { x: el.x + dx, y: el.y + dy };
}

/** Lines units up with an edge or the middle of a box. Without a box, they line up with each other. */
export function alignUnits(units: DesignElement[][], alignment: Alignment, box?: Box): Patches {
  const patches: Patches = {};
  const target = box ?? unionOf(units.map(boxOf));
  if (!target) return patches;
  for (const unit of units) {
    const own = boxOf(unit);
    const spareX = target.width - own.width;
    const spareY = target.height - own.height;
    const x = { left: 0, centre: spareX / 2, right: spareX }[alignment as string];
    const y = { top: 0, middle: spareY / 2, bottom: spareY }[alignment as string];
    shift(patches, unit, x === undefined ? 0 : target.x + x - own.x, y === undefined ? 0 : target.y + y - own.y);
  }
  return patches;
}

/** Makes the gaps between units equal. The outermost two stay where they are. */
export function distributeUnits(units: DesignElement[][], axis: "x" | "y"): Patches {
  const patches: Patches = {};
  if (units.length < 3) return patches;
  const size = axis === "x" ? "width" : "height";
  const sorted = units
    .map((unit) => ({ unit, box: boxOf(unit) }))
    .sort((a, b) => a.box[axis] + a.box[size] / 2 - (b.box[axis] + b.box[size] / 2));
  const first = sorted[0]!.box;
  const last = sorted.at(-1)!.box;
  const used = sorted.reduce((sum, { box }) => sum + box[size], 0);
  const gap = (last[axis] + last[size] - first[axis] - used) / (sorted.length - 1);
  let position = first[axis];
  for (const { unit, box } of sorted) {
    const move = position - box[axis];
    shift(patches, unit, axis === "x" ? move : 0, axis === "y" ? move : 0);
    position += box[size] + gap;
  }
  return patches;
}
