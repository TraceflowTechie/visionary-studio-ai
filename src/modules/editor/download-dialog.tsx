"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { toastError } from "@/components/ui/toast";
import type { DesignDocument } from "@/modules/document";
import { createDesignFile, DESIGN_FILE_EXTENSION, downloadBlob, exportImage, safeFileName } from "@/modules/export";
import { outputSize } from "@/modules/rendering";
import { SliderField } from "./fields";

export function DownloadDialog({ document, pageId, onClose }: { document: DesignDocument; pageId: string; onClose: () => void }) {
  const [format, setFormat] = useState<"png" | "jpg" | "design">("png");
  const [scale, setScale] = useState(1);
  const [transparent, setTransparent] = useState(false);
  const [quality, setQuality] = useState(90);
  const [busy, setBusy] = useState(false);
  const index = Math.max(0, document.pages.findIndex((p) => p.id === pageId));
  const page = document.pages[index]!;
  const several = document.pages.length > 1;

  const download = async () => {
    setBusy(true);
    try {
      const name = safeFileName(document.name) + (several && format !== "design" ? ` - page ${index + 1}` : "");
      if (format === "design") downloadBlob(await createDesignFile(document), name + DESIGN_FILE_EXTENSION);
      else if (format === "png") downloadBlob(await exportImage(page, { format, scale, transparent }), `${name}.png`);
      else downloadBlob(await exportImage(page, { format, scale, quality: quality / 100 }), `${name}.jpg`);
      onClose();
    } catch (error) {
      toastError(error);
      setBusy(false);
    }
  };

  return (
    <Dialog title="Download" onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block font-medium">File type</span>
          <Select value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
            <option value="png">PNG image, best for graphics and text</option>
            <option value="jpg">JPG image, smaller files for photos</option>
            <option value="design">Design file, an editable backup</option>
          </Select>
        </label>
        {format === "design" ? (
          <p className="text-muted">Contains the whole design and its images. Open it again with Import on the dashboard.</p>
        ) : (
          <>
          {several && (
            <p className="text-muted">
              Downloads page {index + 1} of {document.pages.length}, the one you are editing.
            </p>
          )}
          <fieldset>
            <legend className="mb-1.5 font-medium">Size</legend>
            <div className="space-y-1.5">
              {[1, 2, 3].map((option) => {
                const size = outputSize(page, option);
                return (
                  <label key={option} className={`flex items-center gap-2 ${size.supported ? "" : "opacity-50"}`}>
                    <input type="radio" name="scale" className="size-4 accent-accent" checked={scale === option} disabled={!size.supported} onChange={() => setScale(option)} />
                    {option}x
                    <span className="text-muted tabular-nums">
                      {size.width} × {size.height} px{size.supported ? "" : ", too large for the browser"}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          </>
        )}
        {format === "png" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-accent" checked={transparent} onChange={(event) => setTransparent(event.target.checked)} />
            Transparent background
          </label>
        )}
        {format === "jpg" && <SliderField label="Quality" suffix="%" min={10} max={100} value={quality} onChange={setQuality} />}
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void download()}>
            {busy ? "Preparing…" : "Download"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
