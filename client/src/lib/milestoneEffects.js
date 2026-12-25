import { useSyncExternalStore } from "react";

// One switch for a student's milestone theme, opening and cursor trail. It is
// on until they turn it off in the account menu, and remembered per browser.
// public/theme.js reads the same two keys before the page draws.
const OFF_KEY = "milestone-effects";
const LEVEL_KEY = "milestone-level";
const OPENING_KEY = "milestone-opening";

// How often the opening plays, besides the full one when a milestone is new:
// "visit" (each time the site is opened), "daily" or "unlock" (never again).
const OPENING_REPEATS = "daily";

const listeners = new Set();

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage is blocked.
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

let enabled = read(OFF_KEY) !== "off";

export function setEffectsEnabled(on) {
  enabled = on;
  write(OFF_KEY, on ? null : "off");
  listeners.forEach((notify) => notify());
}

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}
export const useEffectsEnabled = () => useSyncExternalStore(subscribe, () => enabled);

// Puts the student's theme on the page; 0 brings back the standard one.
export function applyMilestoneTheme(level) {
  if (level) document.documentElement.dataset.milestone = level;
  else delete document.documentElement.dataset.milestone;
  write(LEVEL_KEY, level ? String(level) : null);
}

export const prefersLessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// "full" for a milestone this browser hasn't shown yet, "short" for a repeat,
// or null. Remembers the answer, so call it once per visit.
export function nextOpening(userId, level) {
  const today = new Date().toDateString();
  const [seenUser, seenLevel, seenDay] = (read(OPENING_KEY) || "").split("|");
  write(OPENING_KEY, [userId, level, today].join("|"));
  if (seenUser !== String(userId) || Number(seenLevel) < level) return "full";
  if (OPENING_REPEATS === "visit") return "short";
  return OPENING_REPEATS === "daily" && seenDay !== today ? "short" : null;
}
