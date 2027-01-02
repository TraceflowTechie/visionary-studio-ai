import { clamp } from "@/lib/utils";
import { lineBoxHeight } from "./factory";
import type { DesignElement, Page } from "./schema";

function scaleElement(el: DesignElement, scale: number, dx: number, dy: number): DesignElement {
  const box = {
    x: el.x * scale + dx,
    y: el.y * scale + dy,
    width: el.width * scale,
    height: el.height * scale,
    shadow: el.shadow && {
      ...el.shadow,
      blur: clamp(el.shadow.blur * scale, 0, 2000),
      offsetX: el.shadow.offsetX * scale,
      offsetY: el.shadow.offsetY * scale,
    },
  };
  switch (el.type) {
    case "text":
      return {
        ...el,
        ...box,
        fontSize: clamp(el.fontSize * scale, 1, 4000),
        letterSpacing: clamp(el.letterSpacing * scale, -100, 500),
        strokeWidth: clamp(el.strokeWidth * scale, 0, 500),
      };
    case "image":
    case "shape":
      return {
        ...el,
        ...box,
        strokeWidth: clamp(el.strokeWidth * scale, 0, 500),
        cornerRadius: clamp(el.cornerRadius * scale, 0, 4000),
      };
    case "line": {
      const strokeWidth = clamp(el.strokeWidth * scale, 1, 500);
      const height = lineBoxHeight(strokeWidth);
      return { ...el, ...box, strokeWidth, height, y: box.y + (box.height - height) / 2 };
    }
  }
}

/** Changes a page's size. Content stays centred, and is scaled to fit inside the new size if asked. */
export function resizePage(page: Page, width: number, height: number, scaleContent: boolean): Page {
  if (page.width === width && page.height === height) return page;
  const scale = scaleContent ? Math.min(width / page.width, height / page.height) : 1;
  const dx = (width - page.width * scale) / 2;
  const dy = (height - page.height * scale) / 2;
  const guides = {
    x: page.guides.x.map((x) => Math.round(x * scale + dx)).filter((x) => x >= 0 && x <= width),
    y: page.guides.y.map((y) => Math.round(y * scale + dy)).filter((y) => y >= 0 && y <= height),
  };
  return { ...page, width, height, guides, elements: page.elements.map((el) => scaleElement(el, scale, dx, dy)) };
}
