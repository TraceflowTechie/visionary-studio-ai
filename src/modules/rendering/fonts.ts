import type { DesignElement, TextElement } from "@/modules/document";

export interface FontOption {
  family: string;
  label: string;
  group: "Sans serif" | "Serif" | "Handwritten" | "Tamil" | "Hindi";
  minWeight: number;
  maxWeight: number;
}

/** Bundled with the app (SIL Open Font License), so designs look the same offline and on every device. */
export const FONTS: FontOption[] = [
  { family: "Inter Variable", label: "Inter", group: "Sans serif", minWeight: 100, maxWeight: 900 },
  { family: "Montserrat Variable", label: "Montserrat", group: "Sans serif", minWeight: 100, maxWeight: 900 },
  { family: "Bricolage Grotesque Variable", label: "Bricolage Grotesque", group: "Sans serif", minWeight: 200, maxWeight: 800 },
  { family: "Oswald Variable", label: "Oswald", group: "Sans serif", minWeight: 200, maxWeight: 700 },
  { family: "Lora Variable", label: "Lora", group: "Serif", minWeight: 400, maxWeight: 700 },
  { family: "Playfair Display Variable", label: "Playfair Display", group: "Serif", minWeight: 400, maxWeight: 900 },
  { family: "Caveat Variable", label: "Caveat", group: "Handwritten", minWeight: 400, maxWeight: 700 },
  { family: "Dancing Script Variable", label: "Dancing Script", group: "Handwritten", minWeight: 400, maxWeight: 700 },
  { family: "Noto Sans Tamil Variable", label: "Noto Sans Tamil", group: "Tamil", minWeight: 100, maxWeight: 900 },
  { family: "Noto Serif Tamil Variable", label: "Noto Serif Tamil", group: "Tamil", minWeight: 100, maxWeight: 900 },
  { family: "Noto Sans Devanagari Variable", label: "Noto Sans Devanagari", group: "Hindi", minWeight: 100, maxWeight: 900 },
  { family: "Noto Serif Devanagari Variable", label: "Noto Serif Devanagari", group: "Hindi", minWeight: 100, maxWeight: 900 },
];

/** Tamil and Hindi text falls back to a font that has those letters, whatever font is chosen. */
export const fontStack = (family: string) =>
  `"${family.replace(/["\\]/g, "")}", "Noto Sans Tamil Variable", "Noto Sans Devanagari Variable", sans-serif`;

export const fontStyle = (el: Pick<TextElement, "italic" | "fontWeight">) =>
  `${el.italic ? "italic " : ""}${el.fontWeight}`;

/** Canvas text does not redraw itself when a web font arrives, so load fonts before drawing or measuring. */
export async function loadFonts(elements: readonly DesignElement[]): Promise<void> {
  await Promise.all(
    elements.map((el) =>
      el.type === "text"
        ? // The text selects which script subsets to fetch. A failed fetch leaves the fallback font.
          document.fonts.load(`${fontStyle(el)} 20px ${fontStack(el.fontFamily)}`, el.text || "A").catch(() => [])
        : null,
    ),
  );
}
