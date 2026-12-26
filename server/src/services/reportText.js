import { stageName } from "./dropOff.service.js";

// Wording the PDF and the spreadsheet share.
export const PLACES = { present: "Class", home: "Home", unknown: "NA", absent: "Absent" };

const timeZone = "Asia/Kolkata";
export const indiaDay = (date) => date.toLocaleDateString("en-CA", { timeZone }); // YYYY-MM-DD
export const longDay = (date) =>
  date ? new Date(date).toLocaleDateString("en-IN", { timeZone, day: "numeric", month: "short", year: "numeric" }) : "To be confirmed";

export const share = (count, total) => (total ? `${Math.round((count / total) * 100)}%` : "-");

// Only the notes this report needs.
export function reportNotes({ stages, events }) {
  const milestone = events.filter((e) => e.passMark !== null);
  const passMarks = new Set(milestone.map((e) => `The pass mark for the ${stageName(e)} is ${e.passMark}%.`));
  return [
    ...(stages.length ? ["A student counts in a step only after passing the one before it."] : []),
    ...(milestone.length ? ["An attempt from home doesn't count for a milestone."] : []),
    ...(events.some((e) => e.kind === "oa") ? ["An attempt from home counts in a mock OA."] : []),
    ...passMarks,
    ...(milestone.length ? ["New passes: students who passed that milestone for the first time there."] : []),
    "NA: there is a mark, but where it was taken isn't recorded.",
    "No result: no mark, and nothing says the student was absent.",
    ...stages.filter((s) => s.outside).map((s) => `${s.outside} more sat the ${stageName(s)} without passing the step before it, so they aren't in its step.`),
    ...events.filter((e) => !e.resultsFinal).map((e) => `Results for ${e.title} are still coming in.`),
  ];
}
