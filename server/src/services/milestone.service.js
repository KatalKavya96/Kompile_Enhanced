import mongoose from "mongoose";
import { User, PlatformProfile } from "../models/user.models.js";
import { Sheet } from "../models/sheet.models.js";
import { SheetQuestion } from "../models/sheetQuestion.models.js";
import { UserSheetProgress } from "../models/userSheetProgress.models.js";
import {
  MilestoneLevel,
  EventScore,
  MilestoneEvent,
  MilestoneAward,
} from "../models/milestone.models.js";
import { DEFAULT_MILESTONE_LEVELS } from "../config/milestoneDefaults.js";
import { badgeRank } from "../config/contestBadges.js";
import { sameHandle } from "../utils/handles.js";
import { remember } from "../utils/remember.js";
import { describeEvents, evaluateMilestones } from "./milestone.evaluator.js";

// Fills the levels collection on first use; never overwrites admin edits.
export async function ensureMilestoneLevels() {
  if (await MilestoneLevel.exists({})) return;
  try {
    await MilestoneLevel.insertMany(DEFAULT_MILESTONE_LEVELS, { ordered: false });
  } catch (err) {
    if (err?.code !== 11000 && !err?.writeErrors?.every((e) => e.code === 11000)) throw err;
  }
}

// Levels are copied into the database once, so one seeded before the badges were
// required doesn't have them. Adds only what is missing, before the other
// requirements, and leaves those and any pass mark as they are. Runs at start.
export async function addBadgeRequirements() {
  const added = [];
  for (const { level, criteria } of DEFAULT_MILESTONE_LEVELS) {
    const missing = criteria.filter((c) => ["contest_badge", "admin_check"].includes(c.type));
    if (!missing.length) continue;
    const { modifiedCount } = await MilestoneLevel.updateOne(
      { level, "criteria.type": { $ne: "contest_badge" } },
      { $push: { criteria: { $each: missing, $position: 0 } } },
    );
    if (modifiedCount) added.push(level);
  }
  if (added.length) getMilestoneLevels.clear();
  return added;
}

// Nearly every page needs these. Call getMilestoneLevels.clear() after a change.
export const getMilestoneLevels = remember(async () => {
  await ensureMilestoneLevels();
  return MilestoneLevel.find().sort({ level: 1 }).lean();
});

const sheetSizes = remember(async (slugs) => {
  const sheets = await Sheet.find({ slug: { $in: slugs.split(",") } }).select("_id slug").lean();
  return Promise.all(sheets.map(async (s) => ({ ...s, total: await SheetQuestion.countDocuments({ sheetId: s._id }) })));
});

// { userId: { slug: { done, total } } } for the sheets some level asks for.
async function sheetProgress(userIds, slugs) {
  if (!slugs.length) return () => ({});
  const sheets = await sheetSizes(slugs.join(","));
  const done = await UserSheetProgress.aggregate([
    { $match: { userId: { $in: userIds }, sheetId: { $in: sheets.map((s) => s._id) }, completed: true } },
    { $group: { _id: { userId: "$userId", sheetId: "$sheetId" }, count: { $sum: 1 } } },
  ]);
  const counts = new Map(done.map((d) => [`${d._id.userId}:${d._id.sheetId}`, d.count]));
  return (userId) =>
    Object.fromEntries(
      sheets.map((s) => [s.slug, { done: counts.get(`${userId}:${s._id}`) || 0, total: s.total }]),
    );
}

// Best and average percentage per (level, kind) across all events. Retests
// count the best; the average is only shown. Absences and
// attempts from home are left out.
async function eventPercents(userIds) {
  const rows = await EventScore.aggregate([
    { $match: { userId: { $in: userIds }, attendance: { $nin: ["home", "absent"] } } },
    { $group: { _id: { userId: "$userId", level: "$level", kind: "$kind" }, best: { $max: "$percent" }, average: { $avg: "$percent" }, attempts: { $sum: 1 } } },
  ]);
  const byUser = new Map();
  for (const { _id, best, average, attempts } of rows) {
    const id = String(_id.userId);
    const key = `${_id.level}:${_id.kind}`;
    const entry = byUser.get(id) || { best: {}, attempts: {} };
    entry.best[key] = best;
    entry.attempts[key] = { average: Math.round(average * 100) / 100, attempts };
    byUser.set(id, entry);
  }
  return byUser;
}

// Only a verified LeetCode account whose stored profile matches the current
// handle counts, so stats from an old or unverified handle are ignored.
function leetcodeFacts(user, profile) {
  const entry = user.connectedPlatforms?.find((p) => p.platform === "leetcode");
  if (!entry?.isVerified) return { verified: false, handle: entry?.username || null };
  const matches = sameHandle(profile?.handle, entry.username);
  return {
    verified: true,
    handle: entry.username,
    totalQuestions: matches ? profile.stats?.totalQuestions || 0 : 0,
    peakRating: matches ? profile.peakRating ?? null : null,
    // contestBadge covers profiles not synced since peakBadge was added.
    peakBadge: matches ? Math.max(profile.peakBadge ?? 0, badgeRank(profile.contestBadge)) : 0,
    lastSyncedAt: matches ? profile.lastSyncedAt : null,
  };
}

// Evaluates many students with a fixed number of queries. `users` need _id and
// connectedPlatforms. Returns a Map from user id to the evaluation.
export async function evaluateManyMilestones(users) {
  const ids = users.map((u) => new mongoose.Types.ObjectId(String(u._id)));
  const levels = await getMilestoneLevels();
  const slugs = [
    ...new Set(levels.flatMap((l) => l.criteria.filter((c) => c.sheetSlug).map((c) => c.sheetSlug))),
  ];
  const [profiles, sheetsOf, percents, awardRows] = await Promise.all([
    PlatformProfile.find({ userId: { $in: ids }, platform: "leetcode" })
      .select("userId handle stats.totalQuestions peakRating peakBadge contestBadge lastSyncedAt")
      .lean(),
    sheetProgress(ids, slugs),
    eventPercents(ids),
    MilestoneAward.find({ userId: { $in: ids } }).select("userId level awardedAt").sort({ level: 1 }).lean(),
  ]);
  const profileOf = new Map(profiles.map((p) => [String(p.userId), p]));
  const awardsOf = Map.groupBy(awardRows, (a) => String(a.userId));

  return new Map(users.map((user) => {
    const id = String(user._id);
    const leetcode = leetcodeFacts(user, profileOf.get(id));
    const awards = (awardsOf.get(id) || []).map(({ _id, level, awardedAt }) => ({ _id, level, awardedAt }));
    const { best: bestEventPercent = {}, attempts: eventAttempts } = percents.get(id) || {};
    const result = evaluateMilestones({
      levels,
      leetcode,
      sheets: sheetsOf(id),
      bestEventPercent,
      eventAttempts,
      awardedLevels: awards.map((a) => a.level),
    });
    return [id, { ...result, leetcode, awards, bestEventPercent }];
  }));
}

// The level a student has met every requirement for but doesn't have yet, else
// null. A level with a part the site can't check (M5) never counts as ready.
export function readyLevel({ canSubmit, nextLevel, levels }) {
  if (!canSubmit) return null;
  const { criteria } = levels.find((l) => l.level === nextLevel);
  return criteria.length && !criteria.some((c) => c.type === "admin_check") ? nextLevel : null;
}

export async function evaluateUserMilestones(userOrId) {
  const user =
    userOrId?.connectedPlatforms !== undefined
      ? userOrId
      : await User.findById(userOrId).select("connectedPlatforms").lean();
  if (!user) return null;
  return (await evaluateManyMilestones([user])).get(String(user._id));
}

// Every contest and mock held so far, as this student should see it.
export async function studentEvents(userId, evaluation) {
  const [events, scores] = await Promise.all([
    MilestoneEvent.find({ $or: [{ heldAt: null }, { heldAt: { $lte: new Date() } }] })
      .select("level kind title heldAt maxScore resultsFinal")
      .sort({ level: 1, heldAt: 1, createdAt: 1 })
      .lean(),
    EventScore.find({ userId }).select("eventId score attendance").lean(),
  ]);
  const scoreOf = new Map(scores.map((s) => [String(s.eventId), s]));
  // MongoDB sorts a missing date first; an unconfirmed one belongs last.
  events.sort((a, b) => a.level - b.level || !a.heldAt - !b.heldAt);
  return describeEvents(events.map((e) => {
    const row = scoreOf.get(String(e._id));
    const { score, attendance } = row ? { attendance: "unknown", ...row } : { score: null, attendance: null };
    return { ...e, score: attendance === "absent" ? null : score, attendance };
  }), evaluation.levels);
}

// The approved milestone of each student, for showing next to their name:
// (id) => level, 0 without an award. The predicted milestone is private and
// must never be mixed in here.
export async function earnedLevels(userIds) {
  const ids = userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await MilestoneAward.aggregate([
    { $match: { userId: { $in: ids } } },
    { $group: { _id: "$userId", level: { $max: "$level" } } },
  ]);
  const levels = new Map(rows.map((r) => [String(r._id), r.level]));
  return (id) => levels.get(String(id)) ?? 0;
}

export async function hasAnyAward(userId) {
  return Boolean(await MilestoneAward.exists({ userId }));
}
