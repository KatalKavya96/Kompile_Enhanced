import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import {
  MilestoneLevel,
  MilestoneEvent,
  EventScore,
  HeldScore,
  MilestoneSubmission,
  MilestoneAward,
} from "../models/milestone.models.js";
import { earnedLevels, evaluateUserMilestones, getMilestoneLevels } from "../services/milestone.service.js";
import { applyHeldScores, scorePercent } from "../services/heldScore.service.js";
import { eventResults } from "../services/eventResults.service.js";
import { isAllowedEmail } from "../utils/email-domain.js";
import { recordAudit } from "../utils/audit.js";
import { clearRankingsCache } from "../services/rankings.service.js";

const MAX_SCORES_PER_REQUEST = 200;
const isId = (v) => typeof v === "string" && mongoose.isValidObjectId(v);

// ---------------- Students ----------------

export const listLevels = asyncHandler(async (req, res) => {
  const levels = await getMilestoneLevels();
  const data = levels.map(({ level, name, color, criteria }) => ({ level, name, color, criteria }));
  return res.status(200).json(new ApiResponse(200, { levels: data }, "Milestone levels"));
});

export const getMyMilestones = asyncHandler(async (req, res) => {
  await applyHeldScores(req.user);
  const evaluation = await evaluateUserMilestones(req.user._id);
  const submissions = await MilestoneSubmission.find({ userId: req.user._id })
    .select("level status note createdAt reviewedAt")
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  return res.status(200).json(new ApiResponse(200, { ...evaluation, submissions }, "Your milestones"));
});

export const submitNextLevel = asyncHandler(async (req, res) => {
  const evaluation = await evaluateUserMilestones(req.user._id);
  if (!evaluation.leetcode.verified) {
    throw new ApiError(400, "Verify your LeetCode account before submitting a milestone");
  }
  const level = evaluation.nextLevel;
  if (!level) throw new ApiError(400, "You have completed every milestone");
  if (!evaluation.canSubmit) {
    throw new ApiError(400, `You haven't met every requirement for Milestone ${level} yet`);
  }

  let submission;
  try {
    submission = await MilestoneSubmission.create({
      userId: req.user._id,
      level,
      snapshot: evaluation.levels.find((l) => l.level === level),
    });
  } catch (err) {
    if (err?.code === 11000) throw new ApiError(409, `Milestone ${level} is already waiting for review`);
    throw err;
  }
  await recordAudit({
    req,
    action: "milestone.submit",
    targetType: "milestoneSubmission",
    targetId: submission._id,
    after: { level },
  });
  return res
    .status(201)
    .json(new ApiResponse(201, { submission }, `Milestone ${level} sent for review`));
});

// What anyone can see: the actual milestone and awards. The predicted
// milestone stays private to the student and admins.
export const getUserMilestones = asyncHandler(async (req, res) => {
  const username = String(req.params.username || "").toLowerCase();
  const user = await User.findOne({ username }).select("_id connectedPlatforms").lean();
  if (!user) throw new ApiError(404, "User not found");
  const evaluation = await evaluateUserMilestones(user);
  const isSelf = req.user && String(req.user._id) === String(user._id);
  const isAdmin = req.user?.role === "admin";
  const actualLevel = evaluation.levels.find((l) => l.level === evaluation.actual);
  const data = {
    actual: evaluation.actual,
    badge: actualLevel ? { level: actualLevel.level, name: actualLevel.name, color: actualLevel.color } : null,
    awards: evaluation.awards.map(({ level, awardedAt }) => ({ level, awardedAt })),
  };
  if (isSelf || isAdmin) data.predicted = evaluation.predicted;
  return res.status(200).json(new ApiResponse(200, data, "Milestones"));
});

// ---------------- Admins ----------------

// Body: { kind, minPercent }. Awards already given stay; everyone else is
// checked against the new mark, including requests waiting for review.
export const setPassMark = asyncHandler(async (req, res) => {
  const level = Number(req.params.level);
  const { kind, minPercent } = req.body ?? {};
  if (!Number.isInteger(level) || !["contest", "mock"].includes(kind)) throw new ApiError(400, "Unknown pass mark");
  if (typeof minPercent !== "number" || !(minPercent >= 1 && minPercent <= 100)) {
    throw new ApiError(400, "The pass mark must be from 1 to 100");
  }
  const before = await MilestoneLevel.findOneAndUpdate(
    { level, criteria: { $elemMatch: { type: "event_score", eventKind: kind } } },
    { $set: { "criteria.$.minPercent": minPercent } },
  ).lean();
  if (!before) throw new ApiError(404, `Milestone ${level} has no ${kind} score`);
  await recordAudit({
    req,
    action: "milestone.passmark.change",
    targetType: "milestoneLevel",
    targetId: before._id,
    before: { level, kind, minPercent: before.criteria.find((c) => c.eventKind === kind).minPercent },
    after: { level, kind, minPercent },
  });
  return res.status(200).json(new ApiResponse(200, {}, "Pass mark updated"));
});

function eventDetails({ title, heldAt }) {
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) {
    throw new ApiError(400, "Title is required (up to 120 characters)");
  }
  const date = typeof heldAt === "string" ? new Date(heldAt) : new Date(NaN);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, "A valid date is required");
  return { title: title.trim(), heldAt: date };
}

export const createEvent = asyncHandler(async (req, res) => {
  const { level, kind, title, heldAt, maxScore } = req.body ?? {};
  const levels = await getMilestoneLevels();
  if (!levels.some((l) => l.level === Number(level))) throw new ApiError(400, "Unknown milestone level");
  if (!["contest", "mock"].includes(kind)) throw new ApiError(400, "Kind must be contest or mock");
  const details = eventDetails({ title, heldAt });
  const max = Number(maxScore);
  if (!Number.isFinite(max) || max < 1) throw new ApiError(400, "Max score must be 1 or more");

  const event = await MilestoneEvent.create({
    level: Number(level),
    kind,
    ...details,
    maxScore: max,
    createdBy: req.user._id,
  });
  await recordAudit({ req, action: "milestone.event.create", targetType: "milestoneEvent", targetId: event._id, after: event.toObject() });
  return res.status(201).json(new ApiResponse(201, { event }, "Event created"));
});

// Only the title and date can change. The level, kind and maximum score are
// what the recorded percentages were worked out from.
export const updateEvent = asyncHandler(async (req, res) => {
  if (!isId(req.params.eventId)) throw new ApiError(400, "Invalid event id");
  const details = eventDetails(req.body ?? {});
  const before = await MilestoneEvent.findByIdAndUpdate(req.params.eventId, { $set: details }).lean();
  if (!before) throw new ApiError(404, "Event not found");
  await recordAudit({
    req,
    action: "milestone.event.change",
    targetType: "milestoneEvent",
    targetId: before._id,
    before: { title: before.title, heldAt: before.heldAt },
    after: details,
  });
  return res.status(200).json(new ApiResponse(200, { event: { ...before, ...details } }, "Event updated"));
});

// For an event entered by mistake or on the wrong scale. Its scores go with it;
// awards already given stay. The audit row keeps every score removed.
export const deleteEvent = asyncHandler(async (req, res) => {
  if (!isId(req.params.eventId)) throw new ApiError(400, "Invalid event id");
  const event = await MilestoneEvent.findById(req.params.eventId).lean();
  if (!event) throw new ApiError(404, "Event not found");
  const [scores, held] = await Promise.all([
    EventScore.find({ eventId: event._id }).select("-_id userId score").lean(),
    HeldScore.find({ eventId: event._id }).select("-_id email score").lean(),
  ]);
  const { level, kind, title, heldAt, maxScore } = event;
  await recordAudit({
    req,
    action: "milestone.event.delete",
    targetType: "milestoneEvent",
    targetId: event._id,
    before: { level, kind, title, heldAt, maxScore, scores, held },
  });
  await MilestoneEvent.deleteOne({ _id: event._id });
  await Promise.all([EventScore.deleteMany({ eventId: event._id }), HeldScore.deleteMany({ eventId: event._id })]);
  return res.status(200).json(new ApiResponse(200, { removed: scores.length + held.length }, "Event deleted"));
});

export const listEvents = asyncHandler(async (req, res) => {
  const [levels, events, saved, held] = await Promise.all([
    getMilestoneLevels(),
    MilestoneEvent.find().sort({ heldAt: -1 }).limit(200).lean(),
    EventScore.aggregate([{ $group: { _id: "$eventId", count: { $sum: 1 } } }]),
    HeldScore.aggregate([{ $group: { _id: "$eventId", count: { $sum: 1 } } }]),
  ]);
  const counts = (rows) => new Map(rows.map((r) => [String(r._id), r.count]));
  const [savedOf, heldOf] = [counts(saved), counts(held)];
  for (const event of events) {
    event.scoreCount = savedOf.get(String(event._id)) ?? 0;
    event.heldCount = heldOf.get(String(event._id)) ?? 0;
  }
  return res.status(200).json(new ApiResponse(200, { levels, events }, "Events"));
});

export const listEventResults = asyncHandler(async (req, res) => {
  if (!isId(req.params.eventId)) throw new ApiError(400, "Invalid event id");
  const event = await MilestoneEvent.findById(req.params.eventId).lean();
  if (!event) throw new ApiError(404, "Event not found");
  return res.status(200).json(new ApiResponse(200, { results: await eventResults(event) }, "Results"));
});

// Number("") and Number(null) are both 0, so a blank cell in the CSV would
// silently replace a real score. Only a number, or text holding one, counts.
export function parseScore(value) {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() ? Number(value) : NaN;
}

// False when the same score was already waiting.
async function holdScore(req, event, email, score) {
  const filter = { eventId: event._id, email };
  const before = await HeldScore.findOneAndUpdate(
    filter,
    { $set: { score, enteredBy: req.user._id } },
    { upsert: true },
  ).lean();
  if (before?.score === score) return false;
  await recordAudit({
    req,
    action: "milestone.score.hold",
    targetType: "heldScore",
    before: before ? { eventId: event._id, email, score: before.score } : null,
    after: { eventId: event._id, email, score },
  });
  return true;
}

// Body: { scores: [{ email | username, score }] }. A score for a student who
// already has one on this event replaces it, and the change is audited. A
// college email without an account is held until that student signs in.
export const recordScores = asyncHandler(async (req, res) => {
  if (!isId(req.params.eventId)) throw new ApiError(400, "Invalid event id");
  const event = await MilestoneEvent.findById(req.params.eventId).lean();
  if (!event) throw new ApiError(404, "Event not found");
  const rows = req.body?.scores;
  if (!Array.isArray(rows) || !rows.length) throw new ApiError(400, "scores must be a non-empty list");
  if (rows.length > MAX_SCORES_PER_REQUEST) {
    throw new ApiError(400, `Send at most ${MAX_SCORES_PER_REQUEST} scores per request`);
  }

  const result = { saved: 0, unchanged: 0, held: 0, unknown: [], invalid: [] };
  for (const row of rows) {
    const key =
      typeof row?.email === "string" ? { email: row.email.trim().toLowerCase() }
      : typeof row?.username === "string" ? { username: row.username.trim().toLowerCase() }
      : null;
    const score = parseScore(row?.score);
    const who = key?.email || key?.username || null;
    if (!key || !Number.isFinite(score) || score < 0 || score > event.maxScore) {
      result.invalid.push(who ?? row);
      continue;
    }
    const student = await User.findOne(key).select("_id").lean();
    if (!student) {
      if (!key.email || !isAllowedEmail(key.email) || /\s/.test(key.email)) {
        result.unknown.push(who);
        continue;
      }
      if (await holdScore(req, event, key.email, score)) result.held += 1;
      else result.unchanged += 1;
      continue;
    }
    const percent = scorePercent(score, event.maxScore);
    const before = await EventScore.findOne({ eventId: event._id, userId: student._id }).lean();
    if (before && before.score === score) {
      result.unchanged += 1;
      continue;
    }
    await EventScore.findOneAndUpdate(
      { eventId: event._id, userId: student._id },
      {
        $set: { score, percent, level: event.level, kind: event.kind, enteredBy: req.user._id },
      },
      { upsert: true },
    );
    await recordAudit({
      req,
      action: before ? "milestone.score.change" : "milestone.score.add",
      targetType: "user",
      targetId: student._id,
      before: before ? { eventId: event._id, score: before.score } : null,
      after: { eventId: event._id, score, percent },
    });
    result.saved += 1;
  }
  return res.status(200).json(new ApiResponse(200, result, "Scores recorded"));
});

export const listSubmissions = asyncHandler(async (req, res) => {
  const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : "pending";
  const submissions = await MilestoneSubmission.find({ status })
    .sort({ createdAt: 1 })
    .limit(200)
    .populate("userId", "username fullname email")
    .lean();
  const levelOf = await earnedLevels(submissions.filter((s) => s.userId).map((s) => s.userId._id));
  for (const { userId } of submissions) if (userId) userId.milestone = levelOf(userId._id);
  return res.status(200).json(new ApiResponse(200, { submissions }, "Submissions"));
});

async function loadPending(id, reviewerId) {
  if (!isId(id)) throw new ApiError(400, "Invalid submission id");
  const submission = await MilestoneSubmission.findById(id).lean();
  if (!submission) throw new ApiError(404, "Submission not found");
  if (submission.status !== "pending") throw new ApiError(409, "This submission was already reviewed");
  if (String(submission.userId) === String(reviewerId)) {
    throw new ApiError(403, "Another admin has to review your own request");
  }
  return submission;
}

export const approveSubmission = asyncHandler(async (req, res) => {
  const submission = await loadPending(req.params.id, req.user._id);

  // Re-check against today's data: a score could have been corrected since.
  const evaluation = await evaluateUserMilestones(submission.userId);
  const level = evaluation.levels.find((l) => l.level === submission.level);
  if (!level || submission.level !== evaluation.actual + 1 || !level.predictedMet || !level.validationMet) {
    throw new ApiError(409, "The student no longer meets every requirement for this level");
  }

  // Claim the submission first so two admins can't approve it twice.
  const claimed = await MilestoneSubmission.findOneAndUpdate(
    { _id: submission._id, status: "pending" },
    { $set: { status: "approved", reviewedBy: req.user._id, reviewedAt: new Date(), note: String(req.body?.note || "").slice(0, 500) } },
    { returnDocument: "after" },
  );
  if (!claimed) throw new ApiError(409, "This submission was already reviewed");

  let award;
  try {
    award = await MilestoneAward.create({
      userId: submission.userId,
      level: submission.level,
      submissionId: submission._id,
      approvedBy: req.user._id,
      snapshot: level,
    });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    award = await MilestoneAward.findOne({ userId: submission.userId, level: submission.level }).lean();
  }
  await recordAudit({
    req,
    action: "milestone.award",
    targetType: "user",
    targetId: submission.userId,
    after: { level: submission.level, submissionId: submission._id },
  });
  clearRankingsCache(); // a new award changes milestone leaderboards at once
  return res.status(200).json(new ApiResponse(200, { award }, `Milestone ${submission.level} awarded`));
});

export const rejectSubmission = asyncHandler(async (req, res) => {
  const submission = await loadPending(req.params.id, req.user._id);
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : "";
  if (!note) throw new ApiError(400, "Add a note so the student knows what to fix");
  const claimed = await MilestoneSubmission.findOneAndUpdate(
    { _id: submission._id, status: "pending" },
    { $set: { status: "rejected", reviewedBy: req.user._id, reviewedAt: new Date(), note } },
    { returnDocument: "after" },
  );
  if (!claimed) throw new ApiError(409, "This submission was already reviewed");
  await recordAudit({
    req,
    action: "milestone.reject",
    targetType: "milestoneSubmission",
    targetId: submission._id,
    after: { level: submission.level, note },
  });
  return res.status(200).json(new ApiResponse(200, { submission: claimed }, "Submission rejected"));
});
