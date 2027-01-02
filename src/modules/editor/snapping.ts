import type { Box, Guides } from "@/modules/document";

export interface Guide {
  axis: "x" | "y";
  position: number;
}

const edges = (start: number, size: number) => [start, start + size / 2, start + size];

function snapAxis(moving: number[], targets: number[], threshold: number) {
  let best: { shift: number; position: number } | null = null;
  for (const target of targets) {
    for (const edge of moving) {
      const shift = target - edge;
      if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift))) {
        best = { shift, position: target };
      }
    }
  }
  return best;
}

/** The small shift that lines a box up with the nearest guide, or edge or centre of another box, on each axis. */
export function snapBox(moving: Box, targets: Box[], threshold: number, lines: Guides = { x: [], y: [] }) {
  const x = snapAxis(edges(moving.x, moving.width), [...lines.x, ...targets.flatMap((t) => edges(t.x, t.width))], threshold);
  const y = snapAxis(edges(moving.y, moving.height), [...lines.y, ...targets.flatMap((t) => edges(t.y, t.height))], threshold);
  const guides: Guide[] = [];
  if (x) guides.push({ axis: "x", position: x.position });
  if (y) guides.push({ axis: "y", position: y.position });
  return { dx: x?.shift ?? 0, dy: y?.shift ?? 0, guides };
}
