import { useSyncExternalStore } from "react";

// The "dark" class on <html> is the single source of truth. public/theme.js
// sets it before React loads; the choice is remembered in localStorage.
const root = document.documentElement;
const listeners = new Set();

const isDark = () => root.classList.contains("dark");

function apply(dark) {
  root.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b0c0e" : "#f6f7f9");
  listeners.forEach((notify) => notify());
}

export function setDark(dark) {
  apply(dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

// Keeps other open tabs in step.
window.addEventListener("storage", (e) => {
  if (e.key === "theme") apply(e.newValue !== "light");
});

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export const useIsDark = () => useSyncExternalStore(subscribe, isDark);
