"use client";
import { Circle, ImagePlus, Minus, MoveRight, Square, Star, Triangle, type LucideIcon } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { ACCEPTED_IMAGES } from "@/modules/assets";
import { createLine, createShape, createText, type ShapeKind } from "@/modules/document";
import { measureTextHeight } from "@/modules/rendering";
import { useEditorStore } from "./context";
import { addImages } from "./images";
import { pageOf } from "./store";

const TEXTS = [
  { label: "Add a heading", name: "Heading", scale: 0.09, weight: 700, className: "font-display text-xl font-bold" },
  { label: "Add a subheading", name: "Subheading", scale: 0.05, weight: 600, className: "text-base font-semibold" },
  { label: "Add body text", name: "Body text", scale: 0.03, weight: 400, className: "text-sm" },
];
const SHAPES: { kind: ShapeKind; label: string; icon: LucideIcon }[] = [
  { kind: "rectangle", label: "Rectangle", icon: Square },
  { kind: "ellipse", label: "Ellipse", icon: Circle },
  { kind: "triangle", label: "Triangle", icon: Triangle },
  { kind: "star", label: "Star", icon: Star },
];
const tile =
  "flex flex-col items-center gap-1.5 rounded-md border border-line py-2.5 text-xs hover:bg-raised [&_svg]:size-6 [&_svg]:stroke-[1.5]";

export function Tools() {
  const store = useEditorStore();
  const fileInput = useRef<HTMLInputElement>(null);

  const addText = ({ label, name, scale, weight }: (typeof TEXTS)[number]) => {
    const page = pageOf(store.getState());
    const fontSize = Math.max(8, Math.round(Math.min(page.width, page.height) * scale));
    const text = createText(page, { name, text: label.replace("Add a ", "Your ").replace("Add ", "Your "), fontSize, fontWeight: weight });
    const height = measureTextHeight(text);
    store.getState().add([{ ...text, height, y: (page.height - height) / 2 }]);
  };

  return (
    <aside aria-label="Add elements" className="w-52 shrink-0 space-y-6 overflow-y-auto border-r border-line bg-surface p-4">
      <section aria-labelledby="tools-text">
        <h2 id="tools-text" className="mb-2 font-medium text-muted">Text</h2>
        <div className="space-y-1.5">
          {TEXTS.map((item) => (
            <button
              key={item.name}
              className={`block w-full rounded-md border border-line px-3 py-2 text-left hover:bg-raised ${item.className}`}
              onClick={() => addText(item)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="tools-shapes">
        <h2 id="tools-shapes" className="mb-2 font-medium text-muted">Shapes and lines</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {SHAPES.map(({ kind, label, icon: Icon }) => (
            <button key={kind} className={tile} onClick={() => store.getState().add([createShape(pageOf(store.getState()), kind)])}>
              <Icon /> {label}
            </button>
          ))}
          <button className={tile} onClick={() => store.getState().add([createLine(pageOf(store.getState()), false)])}>
            <Minus /> Line
          </button>
          <button className={tile} onClick={() => store.getState().add([createLine(pageOf(store.getState()), true)])}>
            <MoveRight /> Arrow
          </button>
        </div>
      </section>
      <section aria-labelledby="tools-images">
        <h2 id="tools-images" className="mb-2 font-medium text-muted">Images</h2>
        <Button className="w-full" onClick={() => fileInput.current?.click()}>
          <ImagePlus /> Upload images
        </Button>
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple
          data-testid="image-input"
          accept={ACCEPTED_IMAGES}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            void addImages(store, files);
          }}
        />
        <p className="mt-2 text-xs text-muted">PNG, JPG or WEBP up to 25 MB. You can also drop or paste them on the canvas.</p>
      </section>
    </aside>
  );
}
