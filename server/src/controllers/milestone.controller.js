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
import { earnedLevels, evaluateUserMilestones, getMilestoneLevels, studentEvents } from "../services/milestone.service.js";
import { nextMilestone } from "../services/nextMilestone.js";
import { nextContest, withMarksLeft } from "../services/nextContest.js";
import { scoreSections, sharedAverages } from "../services/milestone.evaluator.js";
import { applyHeldScores, scorePercent } from "../services/heldScore.service.js";
import { planScores } from "../services/scorePlan.service.js";
import { eventResults } from "../services/eventResults.service.js";
import { sectionProgress } from "../services/assignment.service.js";
import { RosterEntry } from "../models/roster.models.js";
import { recordAudit, recordAudits } from "../utils/audit.js";
import { batchRank, clearRankingsCache } from "../services/rankings.service.js";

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
  const [submissions, events] = await Promise.all([
    MilestoneSubmission.find({ userId: req.user._id })
      .select("level status note createdAt reviewedAt")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    studentEvents(req.user._id, evaluation),
  ]);
  return res.status(200).json(new ApiResponse(200, { ...evaluation, submissions, events, progress: nextMilestone(evaluation) }, "Your milestones"));
});

// Every contest, mock and OA held, grouped for the Scores page.
export const getMyScores = asyncHandler(async (req, res) => {
  await applyHeldScores(req.user);
  const { levels } = await evaluateUserMilestones(req.user);
  const scores = scoreSections(await studentEvents(req.user._id, { levels }), levels);
  return res.status(200).json(new ApiResponse(200, scores, "Your scores"));
});

// For the ring in the top bar: the same numbers as above, without the lists.
export const getMyProgress = asyncHandler(async (req, res) => {
  const evaluation = await evaluateUserMilestones(req.user);
  return res.status(200).json(new ApiResponse(200, nextMilestone(evaluation), "Your progress"));
});

// Everything about the student that the home page opens with.
export const getMyHome = asyncHandler(async (req, res) => {
  await applyHeldScores(req.user);
  const evaluation = await evaluateUserMilestones(req.user);
  const progress = nextMilestone(evaluation);
  const level = progress.next?.level ?? null;
  const [events, pending, rank] = await Promise.all([
    level === null ? [] : MilestoneEvent.find({ level: { $gte: level } }).select("level kind heldAt hasStartTime maxScore").lean(),
    level === null ? null : MilestoneSubmission.exists({ userId: req.user._id, level, status: "pending" }),
    batchRank(req.user._id),
  ]);
  const data = {
    progress: withMarksLeft(progress, events),
    contest: nextContest(evaluation.levels, events),
    canSubmit: evaluation.canSubmit && !pending,
    waitingForReview: Boolean(pending),
    rank,
  };
  return res.status(200).json(new ApiResponse(200, data, "Your home page"));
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

// What anyone can see: the actual milestone and awards. The batch rank is for
// those who can open the leaderboard, which shows the same thing, and so are the
// milestone averages. The predicted milestone, every single score, what is left and the solved counts stay private to the
// student and admins. So does the enrollment number: result sheets list marks by it.
export const getUserMilestones = asyncHandler(async (req, res) => {
  const username = String(req.params.username || "").toLowerCase();
  const user = await User.findOne({ username }).select("_id email connectedPlatforms").lean();
  if (!user) throw new ApiError(404, "User not found");
  const isSelf = req.user && String(req.user._id) === String(user._id);
  const isAdmin = req.user?.role === "admin";
  if (isSelf) await applyHeldScores(req.user);
  const evaluation = await evaluateUserMilestones(user);
  const actualLevel = evaluation.levels.find((l) => l.level === evaluation.actual);
  const data = {
    actual: evaluation.actual,
    badge: actualLevel ? { level: actualLevel.level, name: actualLevel.name, color: actualLevel.color } : null,
    awards: evaluation.awards.map(({ level, awardedAt }) => ({ level, awardedAt })),
  };
  const isClassmate = Boolean(req.user?.onboardingCompletedAt);
  res.set("Cache-Control", "private, no-store");
  if (isAdmin || isClassmate) data.batchRank = await batchRank(user._id);
  if (isClassmate && !isSelf && !isAdmin) {
    data.averages = sharedAverages(await studentEvents(user._id, evaluation), evaluation.levels);
  }
  if (isSelf || isAdmin) {
    data.predicted = evaluation.predicted;
    const [events, practice, listed] = await Promise.all([
      studentEvents(user._id, evaluation),
      sectionProgress(user._id),
      RosterEntry.findOne({ email: user.email }).select("enrollmentNo").lean(),
    ]);
    data.scores = scoreSections(events, evaluation.levels);
    data.next = evaluation.levels.find((l) => !l.awarded) ?? null;
    data.practice = practice;
    data.enrollmentNo = listed?.enrollmentNo ?? null;
  }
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
  getMilestoneLevels.clear();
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

// The date may be left empty until it is confirmed. "2027-01-16" is a day whose
// start time isn't known, and "2027-01-16T10:00+05:30" has one.
function eventDetails({ title, heldAt, resultsFinal }) {
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) {
    throw new ApiError(400, "Title is required (up to 120 characters)");
  }
  const date = heldAt === "" || heldAt === null ? null : new Date(typeof heldAt === "string" ? heldAt : NaN);
  if (date && Number.isNaN(date.getTime())) throw new ApiError(400, "Enter a valid date, or leave it empty");
  const details = { title: title.trim(), heldAt: date, hasStartTime: Boolean(date) && heldAt.includes("T") };
  if (typeof resultsFinal === "boolean") details.resultsFinal = resultsFinal;
  return details;
}

export const createEvent = asyncHandler(async (req, res) => {
  const { level, kind, title, heldAt, resultsFinal, maxScore } = req.body ?? {};
  if (!["contest", "mock", "oa"].includes(kind)) throw new ApiError(400, "Kind must be contest, mock or oa");
  const levels = await getMilestoneLevels();
  if (kind !== "oa" && !levels.some((l) => l.level === Number(level))) throw new ApiError(400, "Unknown milestone level");
  const details = eventDetails({ title, heldAt, resultsFinal });
  const max = Number(maxScore);
  if (!Number.isFinite(max) || max < 1) throw new ApiError(400, "Max score must be 1 or more");

  const event = await MilestoneEvent.create({
    level: kind === "oa" ? null : Number(level),
    kind,
    ...details,
    maxScore: max,
    createdBy: req.user._id,
  });
  await recordAudit({ req, action: "milestone.event.create", targetType: "milestoneEvent", targetId: event._id, after: event.toObject() });
  return res.status(201).json(new ApiResponse(201, { event }, "Event created"));
});

// Only the title, date and whether all results are in can change. The level, kind and maximum score are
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
    before: { title: before.title, heldAt: before.heldAt, hasStartTime: before.hasStartTime, resultsFinal: before.resultsFinal },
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
    EventScore.find({ eventId: event._id }).select("-_id userId score attendance").lean(),
    HeldScore.find({ eventId: event._id }).select("-_id email score attendance").lean(),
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

// Body: { scores: [{ email | username | enrollmentNo, score, attendance? }] }. Enrollment
// numbers are looked up on the student list. A score for a student who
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

  const { changes, unchanged, unknown, invalid } = await planScores(event, rows);
  const result = { saved: 0, unchanged, held: 0, unknown, invalid };
  const eventId = event._id;
  const enteredBy = req.user._id;
  const [scoreWrites, heldWrites, audits] = [[], [], []];
  for (const { userId, email, before, score, attendance } of changes) {
    const past = before && { eventId, ...before };
    if (userId) {
      const percent = scorePercent(score, event.maxScore);
      scoreWrites.push({
        updateOne: {
          filter: { eventId, userId },
          update: { $set: { score, percent, attendance, level: event.level, kind: event.kind, enteredBy } },
          upsert: true,
        },
      });
      audits.push({
        action: before ? "milestone.score.change" : "milestone.score.add",
        targetType: "user",
        targetId: userId,
        before: past,
        after: { eventId, score, percent, attendance },
      });
      result.saved += 1;
    } else {
      heldWrites.push({
        updateOne: { filter: { eventId, email }, update: { $set: { score, attendance, enteredBy } }, upsert: true },
      });
      audits.push({
        action: "milestone.score.hold",
        targetType: "heldScore",
        before: past && { eventId, email, ...before },
        after: { eventId, email, score, attendance },
      });
      result.held += 1;
    }
  }
  if (scoreWrites.length) await EventScore.bulkWrite(scoreWrites);
  if (heldWrites.length) await HeldScore.bulkWrite(heldWrites);
  await recordAudits(req, audits);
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

// Gives a level for good and records who gave it. Null when the student
// already has it, such as when two admins press the button together.
async function giveAward(req, { userId, level, submissionId }) {
  let award;
  try {
    award = await MilestoneAward.create({
      userId,
      level: level.level,
      submissionId,
      approvedBy: req.user._id,
      snapshot: level,
    });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return null;
  }
  await recordAudit({
    req,
    action: "milestone.award",
    targetType: "user",
    targetId: userId,
    after: { level: level.level, ...(submissionId ? { submissionId } : { withoutRequest: true }) },
  });
  clearRankingsCache(); // a new award changes milestone leaderboards at once
  return award;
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

  const award =
    (await giveAward(req, { userId: submission.userId, level, submissionId: submission._id })) ??
    (await MilestoneAward.findOne({ userId: submission.userId, level: submission.level }).lean());
  return res.status(200).json(new ApiResponse(200, { award }, `Milestone ${submission.level} awarded`));
});

// Body: { level }. Passes a student who meets every requirement but hasn't
// sent a request. The level is sent so that a page left open, or a double
// click, can't award the next one by accident.
export const awardStudent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) throw new ApiError(400, "Invalid student id");
  if (id === String(req.user._id)) throw new ApiError(403, "Another admin has to pass you");
  const evaluation = await evaluateUserMilestones(id);
  if (!evaluation) throw new ApiError(404, "Student not found");

  const level = evaluation.levels.find((l) => l.level === req.body?.level);
  if (!level) throw new ApiError(400, "Unknown milestone level");
  if (level.awarded) throw new ApiError(409, `The student already has Milestone ${level.level}`);
  if (level.level !== evaluation.nextLevel) throw new ApiError(409, `Milestone ${evaluation.nextLevel} comes first`);
  if (!evaluation.leetcode.verified) throw new ApiError(409, "The student hasn't verified their LeetCode account yet");
  if (!evaluation.canSubmit) {
    const missing = level.criteria.filter((c) => !c.met && c.type !== "admin_check").map((c) => c.label);
    throw new ApiError(409, `Not every requirement is met yet: ${missing.join(", ")}`);
  }

  // A request already waiting is approved along the way, so it leaves the queue.
  const request = await MilestoneSubmission.findOneAndUpdate(
    { userId: id, level: level.level, status: "pending" },
    { $set: { status: "approved", reviewedBy: req.user._id, reviewedAt: new Date() } },
  ).lean();
  const award = await giveAward(req, { userId: id, level, submissionId: request?._id });
  if (!award) throw new ApiError(409, `The student already has Milestone ${level.level}`);
  return res.status(201).json(new ApiResponse(201, { award }, `Milestone ${level.level} awarded`));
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
