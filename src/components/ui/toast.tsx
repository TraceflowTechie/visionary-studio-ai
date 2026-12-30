"use client";
import { X } from "lucide-react";
import { create } from "zustand";
import { createId } from "@/lib/id";

interface Toast {
  id: string;
  message: string;
  error: boolean;
}
const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));
const dismiss = (id: string) => useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

function show(message: string, error: boolean) {
  const id = createId();
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, error }] }));
  setTimeout(() => dismiss(id), error ? 10_000 : 4_000);
}

export const toast = (message: string) => show(message, false);

export function toastError(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    show("This browser is out of storage space. Delete some designs and try again.", true);
  } else {
    show(error instanceof Error && error.message ? error.message : "Something went wrong.", true);
  }
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex max-w-[90vw] items-center gap-3 rounded-md px-4 py-2.5 shadow-lg ${t.error ? "bg-danger text-surface" : "bg-ink text-surface"}`}
        >
          {t.message}
          <button aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
