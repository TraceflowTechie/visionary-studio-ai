import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./theme-script";

const EVENT = "visionary-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function useTheme() {
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
  const toggle = () => {
    document.documentElement.classList.toggle("dark", !dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return { dark, toggle };
}
