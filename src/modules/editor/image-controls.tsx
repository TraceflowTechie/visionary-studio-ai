"use client";
import { Crop, FlipHorizontal2, FlipVertical2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button, IconButton } from "@/components/ui/button";
import {
  centredWindow,
  cropTo,
  IMAGE_FILTERS,
  IMAGE_MASKS,
  NO_IMAGE_EFFECTS,
  uncroppedBox,
  type ImageElement,
  type ImageFilter,
  type ImageMask,
} from "@/modules/document";
import { hasEffects, pictureSource, tracePath } from "@/modules/rendering";
import { useEditor, useEditorStore } from "./context";
import { Check, ColorField, NumberField, Section, SliderField, type ControlProps } from "./fields";
import { useAssetImage } from "./use-asset-image";

const FILTER_NAMES: Record<ImageFilter, string> = {
  none: "Original", mono: "Mono", noir: "Noir", sepia: "Sepia", warm: "Warm", cool: "Cool", vivid: "Vivid", faded: "Faded",
};
const MASK_NAMES: Record<ImageMask, string> = {
  none: "Rectangle", ellipse: "Ellipse", arch: "Arch", hexagon: "Hexagon", triangle: "Triangle", star: "Star", heart: "Heart",
};
const RATIOS: [string, number][] = [["1:1", 1], ["4:5", 4 / 5], ["3:2", 3 / 2], ["16:9", 16 / 9], ["9:16", 9 / 16]];
const ADJUSTMENTS = [["brightness", "Brightness"], ["contrast", "Contrast"], ["saturation", "Saturation"]] as const;
const swatch = "rounded-md border border-line px-0 py-1 text-center text-xs hover:bg-raised disabled:opacity-40 aria-pressed:border-accent aria-pressed:bg-accent-soft";

function FilterPreview({ crop, image, filter }: { crop: ImageElement["crop"]; image: ImageBitmap; filter: ImageFilter }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height } = crop;
  useEffect(() => {
    const canvas = ref.current!;
    const side = (canvas.width = canvas.height = Math.round(48 * window.devicePixelRatio));
    const aspect = (width * image.width) / (height * image.height);
    // Cover the square preview with the middle of the picture.
    const [w, h] = [side * Math.max(1, aspect), side * Math.max(1, 1 / aspect)];
    const part = pictureSource(image, { ...NO_IMAGE_EFFECTS, filter, crop: { x, y, width, height } }, w);
    canvas
      .getContext("2d")
      ?.drawImage(part.source, part.x, part.y, part.width, part.height, (side - w) / 2, (side - h) / 2, w, h);
  }, [image, filter, x, y, width, height]);
  return <canvas ref={ref} aria-hidden="true" className="mx-auto mb-1 size-12 rounded-sm" />;
}

function MaskIcon({ mask }: { mask: ImageMask }) {
  const ref = useRef<SVGPathElement>(null);
  useEffect(() => {
    // Records the real outline as SVG, so the icon always matches what the mask does.
    const d: string[] = [];
    const put = (command: string) => (...values: number[]) => void d.push(`${command}${values.join(" ")}`);
    tracePath(
      {
        beginPath: () => {},
        closePath: put("Z"),
        moveTo: put("M"),
        lineTo: put("L"),
        arcTo: () => {},
        rect: (x, y, w, h) => void d.push(`M${x} ${y}h${w}v${h}h${-w}`),
        bezierCurveTo: put("C"),
        ellipse: (cx, cy, rx, ry, _rotation, from, to) => {
          const at = (angle: number) => `${cx + rx * Math.cos(angle)} ${cy + ry * Math.sin(angle)}`;
          const middle = (from + to) / 2;
          d.push(`${d.length ? "L" : "M"}${at(from)}A${rx} ${ry} 0 0 1 ${at(middle)}A${rx} ${ry} 0 0 1 ${at(to)}`);
        },
      },
      mask,
      24,
      24,
      0,
    );
    ref.current!.setAttribute("d", d.join(""));
  }, [mask]);
  return (
    <svg viewBox="-1 -1 26 26" aria-hidden="true" className="mx-auto mb-0.5 size-6 fill-current">
      <path ref={ref} />
    </svg>
  );
}

export function ImageControls({ el, single, patch, end, disabled }: ControlProps<ImageElement> & { single: boolean }) {
  const store = useEditorStore();
  const cropping = useEditor((s) => s.editingId === el.id);
  const image = useAssetImage(el.assetId);
  const bordered = el.stroke !== null && el.strokeWidth > 0;
  const full = uncroppedBox(el);

  return (
    <>
      <Section title="Picture">
        <div className="flex gap-1">
          {single && (
            <Button
              size="sm"
              variant={cropping ? "primary" : "outline"}
              disabled={disabled || !image}
              onClick={() => (cropping ? store.getState().finishEditing() : store.getState().startEditing(el.id))}
            >
              <Crop /> {cropping ? "Finish cropping" : "Crop"}
            </Button>
          )}
          {/* Lucide names these icons after the mirror line, not the direction of the flip. */}
          <IconButton label="Flip horizontally" aria-pressed={el.flipX} disabled={disabled} onClick={() => patch({ flipX: !el.flipX })}><FlipVertical2 /></IconButton>
          <IconButton label="Flip vertically" aria-pressed={el.flipY} disabled={disabled} onClick={() => patch({ flipY: !el.flipY })}><FlipHorizontal2 /></IconButton>
        </div>
        {cropping && (
          <div role="group" aria-label="Crop shape" className="flex flex-wrap gap-1">
            <Button size="sm" onClick={() => patch(cropTo(el, full))}>Whole picture</Button>
            {RATIOS.map(([name, ratio]) => (
              <Button key={name} size="sm" onClick={() => patch(cropTo(el, centredWindow(full, ratio)))}>{name}</Button>
            ))}
          </div>
        )}
      </Section>
      <Section title="Frame">
        <div role="group" aria-label="Frame shape" className="grid grid-cols-4 gap-1">
          {IMAGE_MASKS.map((mask) => (
            <button key={mask} className={swatch} aria-pressed={el.mask === mask} disabled={disabled} onClick={() => patch({ mask })}>
              <MaskIcon mask={mask} />
              {MASK_NAMES[mask]}
            </button>
          ))}
        </div>
        {el.mask === "none" && (
          <NumberField label="Corner radius" min={0} max={4000} value={el.cornerRadius} disabled={disabled} onCommit={(cornerRadius) => patch({ cornerRadius })} />
        )}
        <Check
          label="Border"
          checked={bordered}
          disabled={disabled}
          onChange={(on) =>
            patch(on ? { stroke: el.stroke ?? "#1c2321", strokeWidth: Math.max(2, Math.round(Math.min(el.width, el.height) * 0.02)) } : { stroke: null, strokeWidth: 0 })
          }
        />
        {bordered && (
          <>
            <ColorField label="Border colour" value={el.stroke!} disabled={disabled} onChange={(stroke) => patch({ stroke }, "stroke")} onEnd={end} />
            <NumberField label="Border width" min={1} max={500} value={el.strokeWidth} disabled={disabled} onCommit={(strokeWidth) => patch({ strokeWidth })} />
          </>
        )}
      </Section>
      <Section title="Filters and adjustments">
        <div role="group" aria-label="Filter" className="grid grid-cols-4 gap-1">
          {IMAGE_FILTERS.map((filter) => (
            <button key={filter} className={swatch} aria-pressed={el.filter === filter} disabled={disabled} onClick={() => patch({ filter })}>
              {image && <FilterPreview crop={el.crop} image={image} filter={filter} />}
              {FILTER_NAMES[filter]}
            </button>
          ))}
        </div>
        {ADJUSTMENTS.map(([key, label]) => (
          <SliderField key={key} label={label} min={-100} max={100} value={el[key]} disabled={disabled} onChange={(value) => patch({ [key]: value }, key)} onEnd={end} />
        ))}
        <SliderField label="Blur" min={0} max={100} value={el.blur} disabled={disabled} onChange={(blur) => patch({ blur }, "blur")} onEnd={end} />
        {hasEffects(el) && <Button size="sm" disabled={disabled} onClick={() => patch(NO_IMAGE_EFFECTS)}>Reset filters and adjustments</Button>}
      </Section>
    </>
  );
}
