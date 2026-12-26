import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import { AuditLog } from "../models/auditLog.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { MilestoneAward, MilestoneSubmission } from "../models/milestone.models.js";
import { evaluateUserMilestones, studentEvents } from "../services/milestone.service.js";
import { scoreSections } from "../services/milestone.evaluator.js";
import { recordAudit } from "../utils/audit.js";
import { applyHandle, assertHandleAvailable, normalizeHandle } from "../utils/handles.js";
import { escapeRegex } from "../utils/regex.js";
import { isAllowedEmail } from "../utils/email-domain.js";
import { normalizeEnrollmentNo } from "../utils/enrollment.js";
import { RosterEntry } from "../models/roster.models.js";
import { findStudents, notJoined, progressCsv, progressRows, readyStudentIds } from "../services/studentProgress.service.js";
import { batchDropOff } from "../services/dropOff.service.js";
import { studentsNeedingHelp } from "../services/needsHelp.service.js";
import { clearListAccess, listAccessReport, setListOnly } from "../services/listAccess.service.js";
import { clearRankingsCache } from "../services/rankings.service.js";
import { systemChecks } from "../services/systemCheck.service.js";

const toId = (v) => {
  if (typeof v !== "string" || !mongoose.isValidObjectId(v)) throw new ApiError(400, "Invalid id");
  return new mongoose.Types.ObjectId(v);
};

export const getOverview = asyncHandler(async (req, res) => {
  const [students, onboarded, verified, pending, awardsByLevel, missing] = await Promise.all([
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "student", onboardingCompletedAt: { $ne: null } }),
    User.countDocuments({ role: "student", connectedPlatforms: { $elemMatch: { platform: "leetcode", isVerified: true } } }),
    MilestoneSubmission.countDocuments({ status: "pending" }),
    MilestoneAward.aggregate([{ $group: { _id: "$level", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    notJoined(),
  ]);
  return res.status(200).json(
    new ApiResponse(200, {
      students,
      onboarded,
      verified,
      pendingReviews: pending,
      notJoined: missing.length,
      awardsByLevel: awardsByLevel.map((a) => ({ level: a._id, count: a.count })),
    }, "Overview"),
  );
});

// Paginated student table.
export const listStudents = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const match = { role: "student" };
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: "i" };
    const byEnrollment = await RosterEntry.find({ enrollmentNo: rx }).select("email").limit(200).lean();
    match.$or = [
      { username: rx }, { email: rx }, { fullname: rx }, { "connectedPlatforms.username": rx },
      { email: { $in: byEnrollment.map((r) => r.email) } },
    ];
  }
  if (req.query.verified === "true") match.connectedPlatforms = { $elemMatch: { platform: "leetcode", isVerified: true } };
  if (req.query.verified === "false") match.connectedPlatforms = { $not: { $elemMatch: { platform: "leetcode", isVerified: true } } };
  const year = Number.parseInt(req.query.year, 10);
  if (Number.isInteger(year)) match["education.graduationYear"] = year;
  if (req.query.ready === "true") match._id = { $in: await readyStudentIds({ ...match }) };

  const [total, users] = await Promise.all([
    User.countDocuments(match),
    findStudents(match, { skip: (page - 1) * limit, limit }),
  ]);
  const students = await progressRows(users);
  return res.status(200).json(new ApiResponse(200, { students, total, page, limit }, "Students"));
});

export const listNeedsHelp = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await studentsNeedingHelp(), "Students who need help"));
});

export const getDropOff = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await batchDropOff(), "Where the batch drops off"));
});

export const exportStudents = asyncHandler(async (req, res) => {
  const { csv, count } = await progressCsv();
  await recordAudit({ req, action: "students.export", targetType: "user", after: { students: count } });
  const day = new Date().toISOString().slice(0, 10);
  res.attachment(`lcc-dsa-progress-${day}.csv`).type("text/csv").send(csv);
});

export const listNotJoined = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, { students: await notJoined() }, "Not joined yet"));
});

export const getListAccess = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await listAccessReport(), "Who can use the site"));
});

// Body: { on }. Shuts out, or lets back in, everyone who isn't on the student
// list. It never touches an account or its data.
export const setListAccess = asyncHandler(async (req, res) => {
  const on = req.body?.on;
  if (typeof on !== "boolean") throw new ApiError(400, "on must be true or false");
  const before = await listAccessReport();
  if (on && !before.listed) throw new ApiError(409, "Upload the student list first");
  await setListOnly(on);
  clearRankingsCache();
  await recordAudit({ req, action: "access.list_only", targetType: "roster", before: { on: before.on }, after: { on, listed: before.listed, unlisted: before.unlisted.length } });
  return res.status(200).json(new ApiResponse(200, { ...before, on }, on ? "Only students on the list can use the site" : "Any college account can use the site"));
});

const MAX_ROSTER_ROWS = 100;
const rosterText = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// An enrollment number belongs to one email for good. Returns the rows that
// would break that, so they can be reported instead of saved.
async function enrollmentConflicts(updates) {
  const wanted = [...updates].filter(([, set]) => set.enrollmentNo);
  if (!wanted.length) return [];
  const listed = await RosterEntry.find({
    $or: [{ email: { $in: wanted.map(([email]) => email) } }, { enrollmentNo: { $in: wanted.map(([, s]) => s.enrollmentNo) } }],
  }).select("email enrollmentNo").lean();
  const numberOf = new Map(listed.map((r) => [r.email, r.enrollmentNo]));
  const ownerOf = new Map(listed.filter((r) => r.enrollmentNo).map((r) => [r.enrollmentNo, r.email]));

  const conflicts = [];
  for (const [email, { enrollmentNo }] of wanted) {
    const current = numberOf.get(email);
    const owner = ownerOf.get(enrollmentNo);
    if (current && current !== enrollmentNo) conflicts.push({ email, enrollmentNo, reason: `already linked to ${current}` });
    else if (owner && owner !== email) conflicts.push({ email, enrollmentNo, reason: `number belongs to ${owner}` });
    else ownerOf.set(enrollmentNo, email);
  }
  return conflicts;
}

// Body: { students: [{ email, enrollmentNo?, name?, group?, graduationYear? }] }.
// Adds or updates people by email. A column left out of the file keeps its old
// value, and an enrollment number already linked is never replaced.
export const uploadRoster = asyncHandler(async (req, res) => {
  const rows = req.body?.students;
  if (!Array.isArray(rows) || !rows.length) throw new ApiError(400, "students must be a non-empty list");
  if (rows.length > MAX_ROSTER_ROWS) throw new ApiError(400, `Send at most ${MAX_ROSTER_ROWS} students per request`);

  const invalid = [];
  const conflicts = [];
  const updates = new Map();
  for (const row of rows) {
    const email = rosterText(row?.email, 254).toLowerCase();
    if (!isAllowedEmail(email) || /\s/.test(email)) {
      invalid.push(email || "(no email)");
      continue;
    }
    const set = {};
    const fullname = rosterText(row.name, 100);
    const group = rosterText(row.group, 60);
    const year = Number(row.graduationYear);
    const enrollmentNo = normalizeEnrollmentNo(row.enrollmentNo);
    if (enrollmentNo) set.enrollmentNo = enrollmentNo;
    else if (row.enrollmentNo) conflicts.push({ email, enrollmentNo: String(row.enrollmentNo).slice(0, 30), reason: "unreadable number" });
    if (fullname) set.fullname = fullname;
    if (group) set.group = group;
    if (Number.isInteger(year) && year >= 2000 && year <= 2100) set.graduationYear = year;
    const earlier = updates.get(email);
    if (earlier?.enrollmentNo && enrollmentNo && earlier.enrollmentNo !== enrollmentNo) {
      conflicts.push({ email, enrollmentNo, reason: `this file also gives ${earlier.enrollmentNo}` });
      continue;
    }
    updates.set(email, { ...earlier, ...set });
  }
  for (const conflict of await enrollmentConflicts(updates)) {
    conflicts.push(conflict);
    delete updates.get(conflict.email).enrollmentNo;
  }
  let added = 0;
  if (updates.size) {
    const result = await RosterEntry.bulkWrite(
      [...updates].map(([email, set]) => ({
        updateOne: { filter: { email }, update: { $set: { email, ...set } }, upsert: true },
      })),
    );
    added = result.upsertedCount;
    clearListAccess();
    clearRankingsCache();
    await recordAudit({ req, action: "roster.upload", targetType: "roster", after: { added, received: updates.size } });
  }
  return res.status(200).json(
    new ApiResponse(200, { added, updated: updates.size - added, invalid, conflicts }, "Student list saved"),
  );
});

// For someone uploaded by mistake or who has left. Never deletes an account, but
// it can't be used while only students on the list may use the site.
export const removeFromRoster = asyncHandler(async (req, res) => {
  const email = String(req.params.email).toLowerCase();
  const removed = await RosterEntry.findOneAndDelete({ email }).lean();
  if (!removed) throw new ApiError(404, "That email isn't on the student list");
  clearListAccess();
  clearRankingsCache();
  await recordAudit({ req, action: "roster.remove", targetType: "roster", before: { email, enrollmentNo: removed.enrollmentNo } });
  return res.status(200).json(new ApiResponse(200, {}, "Removed from the student list"));
});

export const getSystemChecks = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, { checks: await systemChecks({ req }) }, "Setup"));
});

export const getStudent = asyncHandler(async (req, res) => {
  const id = toId(req.params.id);
  const user = await User.findById(id).select("username fullname email role education connectedPlatforms onboardingCompletedAt createdAt").lean();
  if (!user) throw new ApiError(404, "Student not found");
  const evaluation = await evaluateUserMilestones(user);
  const [events, submissions, audit, listed] = await Promise.all([
    studentEvents(id, evaluation),
    MilestoneSubmission.find({ userId: id }).sort({ createdAt: -1 }).limit(50).lean(),
    AuditLog.find({ targetId: id }).sort({ at: -1 }).limit(50).populate("actorId", "username").lean(),
    RosterEntry.findOne({ email: user.email }).select("enrollmentNo").lean(),
  ]);
  user.enrollmentNo = listed?.enrollmentNo ?? null;
  return res.status(200).json(new ApiResponse(200, { user, evaluation, events, scores: scoreSections(events, evaluation.levels), submissions, audit }, "Student"));
});

// The only way to change a LeetCode handle after the first award. Needs a
// reason, resets verification, frees the old claim and is audited.
export const setStudentLeetcode = asyncHandler(async (req, res) => {
  const id = toId(req.params.id);
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
  if (reason.length < 5) throw new ApiError(400, "Give a reason for changing a student's LeetCode account");
  const handle = normalizeHandle("leetcode", req.body?.handle);
  if (!handle) throw new ApiError(400, "A LeetCode username is required");

  const user = await User.findById(id);
  if (!user) throw new ApiError(404, "Student not found");
  await assertHandleAvailable("leetcode", handle, user._id);
  const change = applyHandle(user, "leetcode", handle);
  if (!change) throw new ApiError(400, "That is already the student's LeetCode username");
  await user.save({ validateBeforeSave: false });
  await HandleClaim.deleteMany({ userId: user._id, platform: "leetcode" });
  await recordAudit({
    req,
    action: "handle.admin_change",
    targetType: "user",
    targetId: user._id,
    before: { platform: "leetcode", handle: change.before || null },
    after: { platform: "leetcode", handle, reason },
  });
  return res.status(200).json(new ApiResponse(200, { handle }, "LeetCode username changed; the student must verify again"));
});

// Newest first, cursor-paginated by time.
export const listAudit = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const filter = {};
  if (typeof req.query.action === "string" && /^[a-z._]{1,40}$/.test(req.query.action)) {
    filter.action = { $regex: `^${escapeRegex(req.query.action)}` };
  }
  if (req.query.targetId) filter.targetId = toId(req.query.targetId);
  if (req.query.before) {
    const d = new Date(req.query.before);
    if (Number.isNaN(d.getTime())) throw new ApiError(400, "Invalid cursor");
    filter.at = { $lt: d };
  }
  const rows = await AuditLog.find(filter).sort({ at: -1 }).limit(limit + 1).populate("actorId", "username").lean();
  const more = rows.length > limit;
  const entries = rows.slice(0, limit);
  return res.status(200).json(
    new ApiResponse(200, { entries, nextCursor: more ? entries.at(-1).at : null }, "Audit log"),
  );
});
