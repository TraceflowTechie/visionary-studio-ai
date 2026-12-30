import Konva from "konva";
import type { TextElement } from "@/modules/document";
import { describeElement } from "./describe";

/** Height the text needs at its current width. Fonts must already be loaded. */
export function measureTextHeight(el: TextElement): number {
  const node = new Konva.Text(describeElement(el, null).config);
  const height = Math.max(1, node.height());
  node.destroy();
  return height;
}
