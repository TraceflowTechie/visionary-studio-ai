"use client";
import dynamic from "next/dynamic";

/** The canvas needs a browser, so the editor is never rendered on the server. */
export const EditorLoader = dynamic(() => import("./editor"), {
  ssr: false,
  loading: () => <p className="grid min-h-dvh place-content-center text-muted">Opening design…</p>,
});
