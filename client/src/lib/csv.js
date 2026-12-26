import { graduationYearFromBatch } from "./batch.js";

// Small CSV reader for score uploads: handles quoted fields, "" escapes,
// CRLF line endings and a header row. Returns { headers, rows }.
export function parseCsv(text) {
  const records = [];
  let field = "";
  let record = [];
  let quoted = false;
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { record.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      record.push(field); field = "";
      if (record.some((f) => f.trim() !== "")) records.push(record);
      record = [];
    } else field += ch;
  }
  record.push(field);
  if (record.some((f) => f.trim() !== "")) records.push(record);

  const [head = [], ...body] = records;
  const headers = head.map((h) => h.trim().toLowerCase());
  const rows = body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows };
}

const pick = (r, ...names) => names.map((n) => r[n]).find(Boolean) || undefined;
const ENROLLMENT = ["enrollment no", "enrollment number", "enrollment no.", "enrollment", "enrolment no", "enrolment number", "enroll no"];
export const hasEnrollment = (headers) => headers.some((h) => ENROLLMENT.includes(h));

// Maps CSV rows to { email | username | enrollmentNo, score, attendance? },
// reporting rows it can't use.
export function toScoreRows(rows) {
  const ok = [];
  const bad = [];
  rows.forEach((r, i) => {
    const id = r.email ? { email: r.email } : r.username ? { username: r.username }
      : pick(r, ...ENROLLMENT) ? { enrollmentNo: pick(r, ...ENROLLMENT) } : null;
    const mark = r.score ?? r.marks;
    const score = Number(mark);
    const attendance = r.attendance || undefined;
    if (id && attendance?.toLowerCase() === "absent" && !score) return ok.push({ ...id, score: 0, attendance });
    // An empty cell is a student without a mark, and Number("") is 0.
    if (!id || mark === "" || !Number.isFinite(score)) bad.push({ rowNumber: i + 1, row: r }); // 1-based, header and blank lines not counted
    else ok.push({ ...id, score, ...(attendance && { attendance }) });
  });
  return { ok, bad };
}

// Maps CSV rows to the student list. Accepts common column names.
export function toRosterRows(rows) {
  const students = rows.map((r) => {
    const batch = graduationYearFromBatch(r.batch);
    return {
    email: pick(r, "email", "email address", "college email"),
    enrollmentNo: pick(r, ...ENROLLMENT),
    name: pick(r, "name", "full name", "student name"),
    group: pick(r, "group", "section", "delegate") || (batch ? undefined : r.batch || undefined),
    graduationYear: pick(r, "graduation year", "grad year", "year") || batch,
    };
  });
  return { ok: students.filter((s) => s.email), skipped: students.filter((s) => !s.email).length };
}
