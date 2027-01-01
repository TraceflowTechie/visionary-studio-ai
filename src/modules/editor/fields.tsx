"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { clamp } from "@/lib/utils";
import { colorSchema, type ElementPatch } from "@/modules/document";

/** Changes the selected elements. Changes with the same group become one undo step until `end` is called. */
export type Patch = (patch: ElementPatch, group?: string) => void;
export interface ControlProps<T> {
  el: T;
  patch: Patch;
  end: () => void;
  disabled: boolean;
}

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-b border-line px-4 py-3.5">
    <h3 className="mb-2.5 font-medium">{title}</h3>
    <div className="space-y-2.5">{children}</div>
  </section>
);

export const Check = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex items-center gap-2">
    <input type="checkbox" className="size-4 accent-accent" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    {label}
  </label>
);

const show = (value: number) => String(Math.round(value * 100) / 100);

/** Applies on Enter, on leaving the field, or with the up and down arrows. */
export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const number = Number(draft);
    if (draft.trim() && Number.isFinite(number) && draft !== show(value)) onCommit(clamp(number, min, max));
    setDraft(null);
  };
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-xs text-muted">{label}</span>
      <Input
        inputMode="decimal"
        className="h-8 tabular-nums"
        disabled={disabled}
        value={draft ?? show(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          else if (event.key === "Escape") setDraft(null);
          else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const base = draft !== null && Number.isFinite(Number(draft)) ? Number(draft) : value;
            const change = (event.key === "ArrowUp" ? step : -step) * (event.shiftKey ? 10 : 1);
            setDraft(null);
            onCommit(clamp(Number(show(base + change)), min, max));
          }
        }}
      />
    </label>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  suffix = "",
  disabled,
  onChange,
  onEnd,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  onEnd?: () => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs text-muted">
        {label}
        <span className="tabular-nums">
          {Math.round(value)}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        className="block w-full accent-accent disabled:opacity-40"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onEnd}
        onKeyUp={onEnd}
        onBlur={onEnd}
      />
    </label>
  );
}

/** While a colour is being dragged in the picker, onChange fires repeatedly; onEnd fires once. */
export function ColorField({
  label,
  value,
  disabled,
  onChange,
  onEnd,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (color: string) => void;
  onEnd: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The browser's own change event marks the end of a pick. React's onChange follows every movement.
    const node = picker.current!;
    node.addEventListener("change", onEnd);
    return () => node.removeEventListener("change", onEnd);
  }, [onEnd]);
  const commit = () => {
    if (draft === null) return;
    const color = `#${draft.trim().replace(/^#/, "").replace(/^([0-9a-f])([0-9a-f])([0-9a-f])$/i, "$1$1$2$2$3$3")}`;
    if (colorSchema.safeParse(color).success) {
      onChange(color.toLowerCase());
      onEnd();
    }
    setDraft(null);
  };
  return (
    <div>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <div className="flex gap-2">
        <input
          ref={picker}
          type="color"
          aria-label={`${label} picker`}
          className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-line bg-surface p-0.5 disabled:opacity-40"
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Input
          aria-label={`${label} hex code`}
          className="h-8 font-mono"
          disabled={disabled}
          value={draft ?? value}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
            else if (event.key === "Escape") setDraft(null);
          }}
        />
      </div>
    </div>
  );
}
