// A batch is saved as its graduation year. Every NST programme runs four years.
const YEARS = 4;
const ORDINALS = ["1st", "2nd", "3rd", "4th"];

export const batchLabel = (graduationYear) =>
  graduationYear ? `${graduationYear - YEARS}\u2013${String(graduationYear).slice(-2)}` : "";

// The academic year turns over in July.
export function studyYear(graduationYear, now = new Date()) {
  if (!graduationYear) return "";
  const session = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const year = session - (graduationYear - YEARS) + 1;
  if (year > YEARS) return "Alumni";
  return year < 1 ? "" : `${ORDINALS[year - 1]} year`;
}

// The four batches on campus, newest first, plus the saved one if it's older.
export function batchOptions(saved, now = new Date()) {
  const newest = (now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1) + YEARS;
  const years = Array.from({ length: YEARS }, (_, i) => newest - i);
  if (saved && !years.includes(Number(saved))) years.push(Number(saved));
  return years.map((value) => ({
    value,
    label: [batchLabel(value), studyYear(value, now)].filter(Boolean).join(" · "),
  }));
}

// Reads "2024-28", "2024–2028" or a joining year such as "2024" from a file.
export function graduationYearFromBatch(text) {
  const match = /^(20\d\d)(?:\s*[-\u2013/]\s*(?:20)?\d\d)?$/.exec(String(text ?? "").trim());
  return match ? Number(match[1]) + YEARS : undefined;
}
