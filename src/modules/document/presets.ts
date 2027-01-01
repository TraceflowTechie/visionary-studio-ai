import { PAGE_MAX, PAGE_MIN } from "./schema";

/** Whether typed text is a usable page width or height. */
export const isPageSize = (text: string) => /^\d+$/.test(text) && +text >= PAGE_MIN && +text <= PAGE_MAX;

export interface Preset {
  name: string;
  width: number;
  height: number;
}

/** Print sizes are at 200 pixels per inch. */
export const PRESETS: Preset[] = [
  { name: "Square post", width: 1080, height: 1080 },
  { name: "Portrait post", width: 1080, height: 1350 },
  { name: "Story or status", width: 1080, height: 1920 },
  { name: "Widescreen slide", width: 1920, height: 1080 },
  { name: "Video thumbnail", width: 1280, height: 720 },
  { name: "Profile banner", width: 1584, height: 396 },
  { name: "A4 poster", width: 1654, height: 2339 },
  { name: "Business card", width: 700, height: 400 },
];
