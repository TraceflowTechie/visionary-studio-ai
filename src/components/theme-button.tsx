"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { IconButton } from "./ui/button";

export function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <IconButton label={dark ? "Use light mode" : "Use dark mode"} onClick={toggle}>
      {dark ? <Sun /> : <Moon />}
    </IconButton>
  );
}
