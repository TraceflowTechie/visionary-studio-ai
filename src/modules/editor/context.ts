"use client";
import { createContext, useContext } from "react";
import { useStore } from "zustand";
import type { EditorState, EditorStore } from "./store";

export const EditorContext = createContext<EditorStore | null>(null);

export function useEditorStore(): EditorStore {
  const store = useContext(EditorContext);
  if (!store) throw new Error("Editor components must be inside EditorContext");
  return store;
}
export const useEditor = <T,>(selector: (state: EditorState) => T): T => useStore(useEditorStore(), selector);
