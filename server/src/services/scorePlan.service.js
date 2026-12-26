import { parseAttendance } from "../config/attendance.js";
import { EventScore, HeldScore } from "../models/milestone.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { User } from "../models/user.models.js";
import { isAllowedEmail } from "../utils/email-domain.js";
import { normalizeEnrollmentNo } from "../utils/enrollment.js";
import { readScoreColumns } from "./scoreColumns.js";

// Number("") and Number(null) are both 0, so a blank cell in the CSV would
// silently replace a real score. Only a number, or text holding one, counts.
export function parseScore(value) {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() ? Number(value) : NaN;
}

const stored = ({ score, attendance = "unknown" }) => ({ score, attendance });

// Works out what a list of scores would change on an event, without saving. An
// upload saves exactly this, and the sheet sync shows it first. Rows are
// { email | username | enrollmentNo, score, attendance? }. A change has a userId,
// or only an email when the student hasn't joined yet. `matched` holds the id or
// email of everyone the list has a score for.
export async function planScores(event, rows) {
  const numbers = rows.map((r) => normalizeEnrollmentNo(r?.enrollmentNo)).filter(Boolean);
  const listed = await RosterEntry.find({ enrollmentNo: { $in: numbers } }).select("email enrollmentNo").lean();
  const emailOf = new Map(listed.map((r) => [r.enrollmentNo, r.email]));

  const plan = { changes: [], unchanged: 0, unknown: [], invalid: [], matched: new Set() };
  const valid = [];
  for (const row of rows) {
    const enrollmentNo = normalizeEnrollmentNo(row?.enrollmentNo);
    const key =
      typeof row?.email === "string" ? { email: row.email.trim().toLowerCase() }
      : typeof row?.username === "string" ? { username: row.username.trim().toLowerCase() }
      : emailOf.has(enrollmentNo) ? { email: emailOf.get(enrollmentNo) }
      : null;
    const attendance = parseAttendance(row?.attendance);
    const absent = attendance === "absent";
    // An absent student may be listed with a blank or a 0, but not with marks.
    const score = absent ? parseScore(row.score) || 0 : parseScore(row?.score);
    const who = enrollmentNo || key?.email || key?.username || null;
    if (!key && enrollmentNo) plan.unknown.push(who);
    else if (!key || attendance === null || (absent && score !== 0) || !Number.isFinite(score) || score < 0 || score > event.maxScore) plan.invalid.push(who ?? row);
    else valid.push({ key, who, score, attendance });
  }

  // Everything is read in a few calls: one call per student made a list of 200
  // take most of a minute.
  const emails = valid.map((v) => v.key.email).filter(Boolean);
  const usernames = valid.map((v) => v.key.username).filter(Boolean);
  const students = await User.find({ $or: [{ email: { $in: emails } }, { username: { $in: usernames } }] })
    .select("email username")
    .lean();
  const studentOf = new Map(students.flatMap((s) => [[`e:${s.email}`, s], [`u:${s.username}`, s]]));
  const [saved, held] = await Promise.all([
    EventScore.find({ eventId: event._id, userId: { $in: students.map((s) => s._id) } }).select("userId score attendance").lean(),
    HeldScore.find({ eventId: event._id, email: { $in: emails } }).select("email score attendance").lean(),
  ]);
  const now = new Map([...saved.map((s) => [String(s.userId), stored(s)]), ...held.map((h) => [h.email, stored(h)])]);

  for (const { key, who, score, attendance: given } of valid) {
    const student = studentOf.get(key.email ? `e:${key.email}` : `u:${key.username}`);
    if (!student && (!key.email || !isAllowedEmail(key.email) || /\s/.test(key.email))) {
      plan.unknown.push(who);
      continue;
    }
    const id = student ? String(student._id) : key.email;
    plan.matched.add(id);
    const before = now.get(id) ?? null;
    // Without the column a score stays as it was marked; only real marks end an absence.
    const keep = before && (before.attendance !== "absent" || score === 0);
    const attendance = given ?? (keep ? before.attendance : "unknown");
    if (before?.score === score && before.attendance === attendance) {
      plan.unchanged += 1;
      continue;
    }
    now.set(id, { score, attendance }); // the same student can be in the file twice
    plan.changes.push({ who, userId: student?._id ?? null, email: student?.email ?? key.email, before, score, attendance });
  }
  return plan;
}

// Students with a mark on the site for this event that a list didn't mention.
async function notMentioned(event, matched) {
  const [saved, held] = await Promise.all([
    EventScore.find({ eventId: event._id }).select("userId score attendance").lean(),
    HeldScore.find({ eventId: event._id }).select("email score attendance").lean(),
  ]);
  const left = saved.filter((s) => !matched.has(String(s.userId)));
  const users = await User.find({ _id: { $in: left.map((s) => s.userId) } }).select("email").lean();
  const emailOf = new Map(users.map((u) => [String(u._id), u.email]));
  return [
    ...left.filter((s) => emailOf.has(String(s.userId))).map((s) => ({ email: emailOf.get(String(s.userId)), ...stored(s) })),
    ...held.filter((h) => !matched.has(h.email)).map((h) => ({ email: h.email, ...stored(h) })),
  ];
}

// What the marks sheet would change, one entry per score column. Null when it
// has no enrollment numbers to match students by.
export async function previewSheet(values, events) {
  const columns = readScoreColumns(values, events);
  if (!columns) return null;
  const listed = await RosterEntry.find().select("email fullname enrollmentNo").lean();
  const listedOf = new Map(listed.map((r) => [r.email, r]));
  const named = ({ email, ...rest }) => ({
    ...rest,
    email,
    name: listedOf.get(email)?.fullname || "",
    enrollmentNo: listedOf.get(email)?.enrollmentNo ?? null,
  });

  return Promise.all(columns.map(async ({ label, reason, event, rows, problems }) => {
    if (!event) return { label, reason };
    const { changes, unchanged, unknown, matched } = await planScores(event, rows);
    const { _id, title, maxScore } = event;
    return {
      label,
      event: { _id, title, maxScore },
      changes: changes.map(({ email, before, score, attendance }) => named({ email, before, score, attendance })),
      unchanged,
      unknown,
      problems,
      missing: (await notMentioned(event, matched)).map(named),
    };
  }));
}
