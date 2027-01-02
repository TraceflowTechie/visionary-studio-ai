"use client";
import { useEffect, useRef } from "react";
import type { TextElement } from "@/modules/document";
import { fontStack, measureText } from "@/modules/rendering";
import { useEditor, useEditorStore } from "./context";

/** A text box placed exactly over the element while its text is edited. */
export function TextOverlay({ element }: { element: TextElement }) {
  const store = useEditorStore();
  const view = useEditor((s) => s.view);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);

  const centre = {
    x: view.panX + (element.x + element.width / 2) * view.zoom,
    y: view.panY + (element.y + element.height / 2) * view.zoom,
  };
  // Curved text is straightened out while it is typed.
  const curved = element.curve !== 0;
  const box = curved ? measureText({ ...element, curve: 0 }, true) : element;
  return (
    <textarea
      ref={ref}
      aria-label="Edit text"
      maxLength={20_000}
      spellCheck={false}
      value={element.text}
      onChange={(event) =>
        store.getState().patchElement(element.id, { text: event.target.value }, `text:${element.id}`)
      }
      onBlur={() => store.getState().finishEditing()}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) event.currentTarget.blur();
      }}
      className="absolute top-0 left-0 m-0 block resize-none overflow-hidden border-0 bg-transparent p-0 break-words outline-none"
      style={{
        width: box.width,
        height: box.height,
        whiteSpace: curved ? "pre" : "pre-wrap",
        transformOrigin: "0 0",
        transform: `translate(${centre.x}px, ${centre.y}px) rotate(${element.rotation}deg) scale(${view.zoom}) translate(-50%, -50%)`,
        fontFamily: fontStack(element.fontFamily),
        fontSize: element.fontSize,
        fontWeight: element.fontWeight,
        fontStyle: element.italic ? "italic" : "normal",
        textDecoration: element.underline ? "underline" : "none",
        textAlign: element.align,
        lineHeight: element.lineHeight,
        letterSpacing: element.letterSpacing,
        color: element.fill,
        caretColor: element.fill,
        opacity: element.opacity,
      }}
    />
  );
}
