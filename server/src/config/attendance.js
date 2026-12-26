// Where a score came from. The site shows these as Class, Home, NA and Absent;
// "unknown" is a real score whose list doesn't say where it was taken.
export const ATTENDANCE = ["present", "home", "unknown", "absent"];

// The words an uploaded list may use.
const WORDS = { present: "present", class: "present", home: "home", na: "unknown", "n/a": "unknown", absent: "absent" };

// undefined when nothing was given, null for a word the site doesn't know:
// guessing could count a score that shouldn't.
export function parseAttendance(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const word = typeof value === "string" ? value.trim().toLowerCase() : "";
  return Object.hasOwn(WORDS, word) ? WORDS[word] : null;
}

// Whether a score counts towards the highest and average, and for a milestone
// towards the pass. One from home counts only in OAs, which decide no milestone.
// An absence is stored with a score of 0 and never counts.
export const counts = ({ attendance, kind }) => attendance !== "absent" && (attendance !== "home" || kind === "oa");
