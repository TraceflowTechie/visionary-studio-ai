"use client";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import { Toaster } from "./ui/toast";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={400}>
      {children}
      <Toaster />
    </Tooltip.Provider>
  );
}
