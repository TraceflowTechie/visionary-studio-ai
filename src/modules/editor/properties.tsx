"use client";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, CopyPlus, Italic, Trash2, Underline,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { clamp } from "@/lib/utils";
import {
  createShadow,
  lineBoxHeight,
  type DesignElement,
  type LineElement,
  type Shadow,
  type ShapeElement,
  type TextElement,
} from "@/modules/document";
import { FONTS } from "@/modules/rendering";
import { useEditor, useEditorStore } from "./context";
import { Check, ColorField, NumberField, Section, SliderField, type ControlProps, type Patch } from "./fields";
import { ImageControls } from "./image-controls";
import { ResizeDialog } from "./resize-dialog";
import { pageOf } from "./store";

const WEIGHTS: [number, string][] = [
  [100, "Thin"], [200, "Extra light"], [300, "Light"], [400, "Regular"], [500, "Medium"],
  [600, "Semibold"], [700, "Bold"], [800, "Extra bold"], [900, "Black"],
];
const FONT_GROUPS = [...new Set(FONTS.map((font) => font.group))];
const ALIGNMENTS = [["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const;

function TextControls({ el, patch, end, disabled }: ControlProps<TextElement>) {
  const font = FONTS.find((f) => f.family === el.fontFamily);
  const weights = WEIGHTS.filter(([w]) => !font || (w >= font.minWeight && w <= font.maxWeight));
  return (
    <Section title="Font and style">
      <label className="block">
        <span className="mb-1 block text-xs text-muted">Font</span>
        <Select
          aria-label="Font"
          className="h-8"
          disabled={disabled}
          value={el.fontFamily}
          onChange={(event) => {
            const next = FONTS.find((f) => f.family === event.target.value)!;
            patch({ fontFamily: next.family, fontWeight: clamp(el.fontWeight, next.minWeight, next.maxWeight) });
          }}
        >
          {!font && <option value={el.fontFamily}>{el.fontFamily}</option>}
          {FONT_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {FONTS.filter((f) => f.group === group).map((f) => (
                <option key={f.family} value={f.family}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Size" min={1} max={4000} value={el.fontSize} disabled={disabled} onCommit={(fontSize) => patch({ fontSize })} />
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Weight</span>
          <Select aria-label="Weight" className="h-8" disabled={disabled} value={el.fontWeight} onChange={(event) => patch({ fontWeight: Number(event.target.value) })}>
            {weights.map(([weight, label]) => (
              <option key={weight} value={weight}>{label}</option>
            ))}
          </Select>
        </label>
        <NumberField label="Line height" min={0.5} max={4} step={0.05} value={el.lineHeight} disabled={disabled} onCommit={(lineHeight) => patch({ lineHeight })} />
        <NumberField label="Letter spacing" min={-100} max={500} value={el.letterSpacing} disabled={disabled} onCommit={(letterSpacing) => patch({ letterSpacing })} />
      </div>
      <div className="flex gap-0.5">
        <IconButton label="Italic" aria-pressed={el.italic} disabled={disabled} onClick={() => patch({ italic: !el.italic })}><Italic /></IconButton>
        <IconButton label="Underline" aria-pressed={el.underline} disabled={disabled} onClick={() => patch({ underline: !el.underline })}><Underline /></IconButton>
        <span className="mx-1 w-px bg-line" />
        {ALIGNMENTS.map(([align, Icon]) => (
          <IconButton key={align} label={`Align ${align}`} aria-pressed={el.align === align} disabled={disabled} onClick={() => patch({ align })}><Icon /></IconButton>
        ))}
      </div>
      <ColorField label="Colour" value={el.fill} disabled={disabled} onChange={(fill) => patch({ fill }, "fill")} onEnd={end} />
    </Section>
  );
}

function ShapeControls({ el, patch, end, disabled }: ControlProps<ShapeElement>) {
  const outlined = el.stroke !== null && el.strokeWidth > 0;
  const outline = () => patch({ stroke: el.stroke ?? "#1c2321", strokeWidth: Math.max(2, Math.round(Math.min(el.width, el.height) * 0.02)) });
  return (
    <Section title="Fill and outline">
      <Check
        label="Fill"
        checked={el.fill !== null}
        disabled={disabled}
        // Something must stay visible, so removing the fill turns the outline on.
        onChange={(on) =>
          on ? patch({ fill: "#1f7a6d" })
            : patch({ fill: null, ...(outlined ? {} : { stroke: el.fill, strokeWidth: Math.max(2, Math.round(Math.min(el.width, el.height) * 0.02)) }) })
        }
      />
      {el.fill !== null && <ColorField label="Fill colour" value={el.fill} disabled={disabled} onChange={(fill) => patch({ fill }, "fill")} onEnd={end} />}
      <Check
        label="Outline"
        checked={outlined}
        disabled={disabled || (outlined && el.fill === null)}
        onChange={(on) => (on ? outline() : patch({ stroke: null, strokeWidth: 0 }))}
      />
      {outlined && (
        <>
          <ColorField label="Outline colour" value={el.stroke!} disabled={disabled} onChange={(stroke) => patch({ stroke }, "stroke")} onEnd={end} />
          <NumberField label="Outline width" min={1} max={500} value={el.strokeWidth} disabled={disabled} onCommit={(strokeWidth) => patch({ strokeWidth })} />
        </>
      )}
      {el.shape === "rectangle" && (
        <NumberField label="Corner radius" min={0} max={4000} value={el.cornerRadius} disabled={disabled} onCommit={(cornerRadius) => patch({ cornerRadius })} />
      )}
    </Section>
  );
}

function LineControls({ el, patch, end, disabled }: ControlProps<LineElement>) {
  return (
    <Section title="Line style">
      <ColorField label="Colour" value={el.stroke} disabled={disabled} onChange={(stroke) => patch({ stroke }, "stroke")} onEnd={end} />
      <NumberField
        label="Thickness" min={1} max={500} value={el.strokeWidth} disabled={disabled}
        onCommit={(strokeWidth) => {
          const height = lineBoxHeight(strokeWidth);
          patch({ strokeWidth, height, y: el.y + (el.height - height) / 2 });
        }}
      />
      <Check label="Arrowhead at start" checked={el.arrowStart} disabled={disabled} onChange={(arrowStart) => patch({ arrowStart })} />
      <Check label="Arrowhead at end" checked={el.arrowEnd} disabled={disabled} onChange={(arrowEnd) => patch({ arrowEnd })} />
    </Section>
  );
}

function PositionControls({ el, patch, disabled }: Omit<ControlProps<DesignElement>, "end">) {
  const resize = (change: { width?: number; height?: number }) => {
    if (el.type !== "image") return patch(change);
    // Images keep their proportions.
    const scale = change.width ? change.width / el.width : change.height! / el.height;
    patch({ width: el.width * scale, height: el.height * scale });
  };
  return (
    <Section title="Position and size">
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="X" min={-1e5} max={1e5} value={el.x} disabled={disabled} onCommit={(x) => patch({ x })} />
        <NumberField label="Y" min={-1e5} max={1e5} value={el.y} disabled={disabled} onCommit={(y) => patch({ y })} />
        <NumberField label="Width" min={1} max={1e5} value={el.width} disabled={disabled} onCommit={(width) => resize({ width })} />
        <NumberField
          label="Height" min={1} max={1e5} value={el.height}
          // Text and lines get their height from their content.
          disabled={disabled || el.type === "text" || el.type === "line"}
          onCommit={(height) => resize({ height })}
        />
        <NumberField label="Rotation (°)" min={-360} max={360} value={el.rotation} disabled={disabled} onCommit={(rotation) => patch({ rotation })} />
      </div>
    </Section>
  );
}

function ShadowControls({ el, patch, end, disabled }: ControlProps<DesignElement>) {
  const page = useEditor(pageOf);
  const { shadow } = el;
  // Several sliders share one object, so each change replaces the whole shadow.
  const change = (part: Partial<Shadow>, group?: string) => shadow && patch({ shadow: { ...shadow, ...part } }, group);
  return (
    <Section title="Shadow">
      <Check label="Show shadow" checked={shadow !== null} disabled={disabled} onChange={(on) => patch({ shadow: on ? createShadow(page) : null })} />
      {shadow && (
        <>
          <ColorField label="Shadow colour" value={shadow.color} disabled={disabled} onChange={(color) => change({ color }, "shadow-color")} onEnd={end} />
          <SliderField label="Shadow strength" suffix="%" min={0} max={100} value={shadow.opacity * 100} disabled={disabled} onChange={(value) => change({ opacity: value / 100 }, "shadow-opacity")} onEnd={end} />
          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Softness" min={0} max={2000} value={shadow.blur} disabled={disabled} onCommit={(blur) => change({ blur })} />
            <NumberField label="Across" min={-10000} max={10000} value={shadow.offsetX} disabled={disabled} onCommit={(offsetX) => change({ offsetX })} />
            <NumberField label="Down" min={-10000} max={10000} value={shadow.offsetY} disabled={disabled} onCommit={(offsetY) => change({ offsetY })} />
          </div>
        </>
      )}
    </Section>
  );
}

const TYPE_NAMES = { text: "Text", image: "Image", shape: "Shape", line: "Line" };

export function Properties() {
  const store = useEditorStore();
  const page = useEditor(pageOf);
  const selection = useEditor((s) => s.selection);
  const end = useCallback(() => store.getState().endGroup(), [store]);
  const [resizing, setResizing] = useState(false);
  const selected = useMemo(() => page.elements.filter((el) => selection.includes(el.id)), [page, selection]);
  const first = selected[0];

  if (!first) {
    return (
      <Section title="Page">
        <div className="flex items-center justify-between">
          <p className="text-muted tabular-nums">{page.width} × {page.height} px</p>
          <Button size="sm" onClick={() => setResizing(true)}>Resize page</Button>
        </div>
        {resizing && <ResizeDialog onClose={() => setResizing(false)} />}
        <ColorField
          label="Background colour"
          value={page.background}
          onChange={(background) => store.getState().run({ type: "update-page", pageId: page.id, patch: { background } }, "background")}
          onEnd={end}
        />
      </Section>
    );
  }

  const state = store.getState();
  const sameType = selected.every((el) => el.type === first.type);
  const disabled = selected.every((el) => el.locked);
  const patch: Patch = (change, group) => state.patchSelection(() => change, group);
  const controls = { patch, end, disabled };
  // Remounting on a new selection discards half-typed values instead of applying them to the wrong element.
  const key = selection.join(" ");
  return (
    <div key={key}>
      <div className="flex items-center gap-0.5 border-b border-line py-2 pr-2 pl-4">
        <h2 className="mr-auto truncate font-medium">
          {selected.length > 1 ? `${selected.length} elements` : TYPE_NAMES[first.type]}
          {disabled && <span className="font-normal text-muted"> (locked)</span>}
        </h2>
        <IconButton label="Duplicate" shortcut="Ctrl+D" onClick={state.duplicateSelection}><CopyPlus /></IconButton>
        <IconButton label="Delete" shortcut="Del" disabled={disabled} onClick={state.removeSelection}><Trash2 /></IconButton>
      </div>
      {sameType && first.type === "text" && <TextControls el={first} {...controls} />}
      {sameType && first.type === "shape" && <ShapeControls el={first} {...controls} />}
      {sameType && first.type === "image" && <ImageControls el={first} single={selected.length === 1} {...controls} />}
      {selected.length === 1 && first.type === "line" && <LineControls el={first} {...controls} />}
      <Section title="Arrange">
        <SliderField label="Opacity" suffix="%" min={0} max={100} value={first.opacity * 100} disabled={disabled} onChange={(value) => patch({ opacity: value / 100 }, "opacity")} onEnd={end} />
        <div className="flex gap-0.5">
          <IconButton label="Bring to front" shortcut="Ctrl+Alt+]" onClick={() => state.restackSelection("front")}><ArrowUpToLine /></IconButton>
          <IconButton label="Bring forward" shortcut="Ctrl+]" onClick={() => state.restackSelection("forward")}><ArrowUp /></IconButton>
          <IconButton label="Send backward" shortcut="Ctrl+[" onClick={() => state.restackSelection("backward")}><ArrowDown /></IconButton>
          <IconButton label="Send to back" shortcut="Ctrl+Alt+[" onClick={() => state.restackSelection("back")}><ArrowDownToLine /></IconButton>
        </div>
      </Section>
      <ShadowControls el={first} {...controls} />
      {selected.length === 1 && <PositionControls el={first} patch={patch} disabled={disabled} />}
    </div>
  );
}
