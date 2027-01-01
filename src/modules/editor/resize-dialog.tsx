"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { isPageSize, PAGE_MAX, PAGE_MIN, PRESETS } from "@/modules/document";
import { useEditor, useEditorStore } from "./context";
import { pageOf } from "./store";

export function ResizeDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const page = useEditor(pageOf);
  const pages = useEditor((s) => s.history.present.pages);
  const [width, setWidth] = useState(String(page.width));
  const [height, setHeight] = useState(String(page.height));
  const [scaleContent, setScaleContent] = useState(true);
  const [all, setAll] = useState(false);
  const ok = isPageSize(width) && isPageSize(height);
  const preset = PRESETS.findIndex((p) => String(p.width) === width && String(p.height) === height);

  return (
    <Dialog title="Resize page" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ok) return;
          store.getState().resizePages(all ? pages.map((p) => p.id) : [page.id], +width, +height, scaleContent);
          onClose();
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-medium">Size</span>
          <Select
            aria-label="Size"
            value={preset}
            onChange={(event) => {
              const next = PRESETS[Number(event.target.value)];
              if (!next) return;
              setWidth(String(next.width));
              setHeight(String(next.height));
            }}
          >
            <option value={-1}>Custom</option>
            {PRESETS.map((p, i) => (
              <option key={p.name} value={i}>
                {p.name}, {p.width} × {p.height}
              </option>
            ))}
          </Select>
        </label>
        <div>
          <div className="flex gap-2">
            <label className="flex-1">
              <span className="mb-1 block text-xs text-muted">Width (px)</span>
              <Input inputMode="numeric" value={width} aria-invalid={!isPageSize(width)} onChange={(e) => setWidth(e.target.value)} />
            </label>
            <label className="flex-1">
              <span className="mb-1 block text-xs text-muted">Height (px)</span>
              <Input inputMode="numeric" value={height} aria-invalid={!isPageSize(height)} onChange={(e) => setHeight(e.target.value)} />
            </label>
          </div>
          <p className={`mt-1.5 text-xs ${ok ? "text-muted" : "text-danger"}`}>
            Whole numbers from {PAGE_MIN} to {PAGE_MAX}.
          </p>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-accent" checked={scaleContent} onChange={(e) => setScaleContent(e.target.checked)} />
          Scale the content to fit
        </label>
        {pages.length > 1 && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-accent" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Resize all {pages.length} pages
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!ok}>
            Resize
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
