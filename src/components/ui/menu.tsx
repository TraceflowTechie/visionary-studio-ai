"use client";
import { DropdownMenu as Radix } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const panel = "z-50 max-h-80 min-w-44 overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-lg";
const row =
  "flex cursor-pointer items-center gap-2.5 rounded px-2.5 py-1.5 outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-raised data-[state=open]:bg-raised [&_svg]:size-4";

export function Menu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content align="end" sideOffset={4} className={panel}>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export function MenuItem({ danger, className, ...props }: ComponentProps<typeof Radix.Item> & { danger?: boolean }) {
  return <Radix.Item className={cn(row, danger && "text-danger", className)} {...props} />;
}

export function SubMenu({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Radix.Sub>
      <Radix.SubTrigger className={row}>{label}</Radix.SubTrigger>
      <Radix.Portal>
        <Radix.SubContent className={panel}>{children}</Radix.SubContent>
      </Radix.Portal>
    </Radix.Sub>
  );
}

export const MenuSeparator = () => <Radix.Separator className="my-1 h-px bg-line" />;
