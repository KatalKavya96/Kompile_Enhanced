import mongoose from "mongoose";
import { User, PlatformProfile } from "../models/user.models.js";
import { Sheet } from "../models/sheet.models.js";
import { SheetQuestion } from "../models/sheetQuestion.models.js";
import { UserSheetProgress } from "../models/userSheetProgress.models.js";
import {
  MilestoneLevel,
  EventScore,
  MilestoneAward,
} from "../models/milestone.models.js";
import { DEFAULT_MILESTONE_LEVELS } from "../config/milestoneDefaults.js";
import { evaluateMilestones } from "./milestone.evaluator.js";

// Fills the levels collection on first use; never overwrites admin edits.
export async function ensureMilestoneLevels() {
  if (await MilestoneLevel.exists({})) return;
  try {
    await MilestoneLevel.insertMany(DEFAULT_MILESTONE_LEVELS, { ordered: false });
  } catch (err) {
    if (err?.code !== 11000 && !err?.writeErrors?.every((e) => e.code === 11000)) throw err;
  }
}

export async function getMilestoneLevels() {
  await ensureMilestoneLevels();
  return MilestoneLevel.find().sort({ level: 1 }).lean();
}

async function sheetProgress(userId, slugs) {
  const out = {};
  if (!slugs.length) return out;
  const sheets = await Sheet.find({ slug: { $in: slugs } }).select("_id slug").lean();
  for (const s of sheets) {
    const [total, done] = await Promise.all([
      SheetQuestion.countDocuments({ sheetId: s._id }),
      UserSheetProgress.countDocuments({ userId, sheetId: s._id, completed: true }),
    ]);
    out[s.slug] = { done, total };
  }
  return out;
}

// Best percentage per (level, kind) across all events: retests count the best.
async function bestEventPercents(userId) {
  const rows = await EventScore.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(String(userId)) } },
    { $group: { _id: { level: "$level", kind: "$kind" }, best: { $max: "$percent" } } },
  ]);
  return Object.fromEntries(rows.map((r) => [`${r._id.level}:${r._id.kind}`, r.best]));
}

// Only a verified LeetCode account whose stored profile matches the current
// handle counts, so stats from an old or unverified handle are ignored.
async function leetcodeFacts(user) {
  const entry = user.connectedPlatforms?.find((p) => p.platform === "leetcode");
  if (!entry?.isVerified) return { verified: false, handle: entry?.username || null };
  const profile = await PlatformProfile.findOne({ userId: user._id, platform: "leetcode" })
    .select("handle stats.totalQuestions peakRating lastSyncedAt")
    .lean();
  const matches = profile && profile.handle?.toLowerCase() === entry.username.toLowerCase();
  return {
    verified: true,
    handle: entry.username,
    totalQuestions: matches ? profile.stats?.totalQuestions || 0 : 0,
    peakRating: matches ? profile.peakRating ?? null : null,
    lastSyncedAt: matches ? profile.lastSyncedAt : null,
  };
}

export async function evaluateUserMilestones(userOrId) {
  const user =
    userOrId?.connectedPlatforms !== undefined
      ? userOrId
      : await User.findById(userOrId).select("connectedPlatforms").lean();
  if (!user) return null;
  const levels = await getMilestoneLevels();
  const slugs = [
    ...new Set(levels.flatMap((l) => l.criteria.filter((c) => c.sheetSlug).map((c) => c.sheetSlug))),
  ];
  const [leetcode, sheets, bestEventPercent, awards] = await Promise.all([
    leetcodeFacts(user),
    sheetProgress(user._id, slugs),
    bestEventPercents(user._id),
    MilestoneAward.find({ userId: user._id }).select("level awardedAt").lean(),
  ]);
  const result = evaluateMilestones({
    levels,
    leetcode,
    sheets,
    bestEventPercent,
    awardedLevels: awards.map((a) => a.level),
  });
  return { ...result, leetcode, awards };
}

export async function hasAnyAward(userId) {
  return Boolean(await MilestoneAward.exists({ userId }));
}
