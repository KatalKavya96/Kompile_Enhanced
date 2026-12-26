import { indiaDay, indiaTime } from "./indiaTime";

const DAY_MS = 86_400_000;

// "Newton M1 contest" on the requirement reads "M1 contest" everywhere else.
// A requirement that names no milestone, like M4's, is called by its kind.
export function contestName({ label = "", level, kind }) {
  const short = label.replace(/^Newton /, "");
  return short.startsWith(`M${level} `) ? short : `M${level} ${kind}`;
}

// The name an event is saved with, so two contests of one kind can be told apart
// in lists of scores: "M1 contest, 11 Jan".
export const contestTitle = (name, day) =>
  `${name}, ${new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })}`;

// A contest day and its start time in India, as the server takes them. The time
// may be left empty while it isn't known.
export const heldAtFrom = (day, time) => (day && time ? `${day}T${time}+05:30` : day);
export const dayOf = ({ heldAt }) => (heldAt ? indiaDay(heldAt) : "");
export const startOf = ({ heldAt, hasStartTime }) =>
  (heldAt && hasStartTime ? new Date(heldAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "");

// What a countdown runs to: the start, or the beginning of the day in India.
export const countdownTo = (event) => (event.hasStartTime ? new Date(event.heldAt) : new Date(`${dayOf(event)}T00:00:00+05:30`));

export const daysUntil = (date, now = new Date()) => (Date.parse(indiaDay(date)) - Date.parse(indiaDay(now))) / DAY_MS;
export function daysLeft(date, now) {
  const days = daysUntil(date, now);
  if (days <= 0) return "Today";
  return days === 1 ? "Tomorrow" : `${days} days left`;
}

// The line under a contest's name: "Saturday, 10:00 am · Pass mark 70%".
export function contestLine({ heldAt, hasStartTime, passMark }) {
  const weekday = heldAt && new Date(heldAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" });
  const when = heldAt ? [weekday, hasStartTime && indiaTime(heldAt)].filter(Boolean).join(", ") : "Date to be announced";
  return passMark == null ? when : `${when} · Pass mark ${passMark}%`;
}
