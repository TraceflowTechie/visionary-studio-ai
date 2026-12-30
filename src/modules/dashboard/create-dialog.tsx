"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PAGE_MAX, PAGE_MIN } from "@/modules/document";
import { PRESETS, type Preset } from "./presets";

const valid = (value: string) => /^\d+$/.test(value) && +value >= PAGE_MIN && +value <= PAGE_MAX;

export function CreateDialog({ onCreate, onClose }: { onCreate: (preset: Preset) => void; onClose: () => void }) {
  const [width, setWidth] = useState("1080");
  const [height, setHeight] = useState("1080");
  const ok = valid(width) && valid(height);
  return (
    <Dialog title="Create a design" onClose={onClose} className="max-w-lg">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ok) onCreate({ name: "Untitled design", width: +width, height: +height });
        }}
      >
        <h3 className="mb-2 font-medium">Custom size</h3>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs text-muted">Width (px)</span>
            <Input autoFocus inputMode="numeric" value={width} aria-invalid={!valid(width)} onChange={(e) => setWidth(e.target.value)} />
          </label>
          <label className="flex-1">
            <span className="mb-1 block text-xs text-muted">Height (px)</span>
            <Input inputMode="numeric" value={height} aria-invalid={!valid(height)} onChange={(e) => setHeight(e.target.value)} />
          </label>
          <Button type="submit" variant="primary" disabled={!ok}>
            Create
          </Button>
        </div>
        <p className={`mt-1.5 text-xs ${ok ? "text-muted" : "text-danger"}`}>
          Whole numbers from {PAGE_MIN} to {PAGE_MAX}.
        </p>
      </form>
      <h3 className="mt-5 mb-2 font-medium">Common sizes</h3>
      <ul className="grid gap-1 sm:grid-cols-2">
        {PRESETS.map((preset) => (
          <li key={preset.name}>
            <button
              className="flex w-full justify-between rounded-md border border-line px-3 py-2 text-left hover:bg-raised"
              onClick={() => onCreate(preset)}
            >
              {preset.name}
              <span className="text-muted tabular-nums">
                {preset.width} × {preset.height}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
