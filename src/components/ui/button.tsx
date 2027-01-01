"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { Tooltip } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-ink hover:bg-[color-mix(in_srgb,var(--accent),black_12%)]",
        outline: "border border-line bg-surface hover:bg-raised",
        ghost: "hover:bg-raised aria-pressed:bg-accent-soft",
        danger: "bg-danger text-surface hover:bg-[color-mix(in_srgb,var(--danger),black_12%)]",
      },
      size: { md: "h-9 px-3.5", sm: "h-8 px-2.5", icon: "size-8" },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

/** An icon-only button. The label is both its accessible name and its tooltip. */
export function IconButton({
  label,
  shortcut,
  variant = "ghost",
  ...props
}: ComponentProps<typeof Button> & { label: string; shortcut?: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <Button aria-label={label} variant={variant} size="icon" {...props} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 rounded bg-ink px-2 py-1 text-xs text-surface shadow-md"
        >
          {label}
          {shortcut && <span className="ml-2 opacity-70">{shortcut}</span>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
