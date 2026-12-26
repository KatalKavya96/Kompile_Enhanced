import { PlatformProfile, User } from "../models/user.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { evaluateManyMilestones, getMilestoneLevels, readyLevel } from "./milestone.service.js";
import { toCsv } from "../utils/csv.js";

// 2028 is the 2024-28 batch, the form the student list upload reads.
export const batchLabel = (year) => (year ? `${year - 4}-${String(year).slice(-2)}` : null);

const PROGRESS_FIELDS =
  "username fullname email education.graduationYear connectedPlatforms onboardingCompletedAt createdAt";

// LeetCode numbers per student, plus the last day with a submission. Some
// people hide their calendar, so recent accepted problems count too.
async function leetcodeStats(userIds) {
  const rows = await PlatformProfile.aggregate([
    { $match: { userId: { $in: userIds }, platform: "leetcode" } },
    {
      $project: {
        userId: 1,
        stats: 1,
        peakRating: 1,
        lastSyncedAt: 1,
        lastActiveAt: {
          $max: [
            {
              $max: {
                $map: {
                  input: { $filter: { input: { $ifNull: ["$heatmap", []] }, cond: { $gt: ["$$this.count", 0] } } },
                  in: "$$this.date",
                },
              },
            },
            { $max: "$recentAcSubmissions.solvedAt" },
          ],
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r.userId), r]));
}

function statusOf(user, leetcode) {
  if (!user.onboardingCompletedAt) return "Signed up";
  return leetcode?.isVerified ? "Verified" : "Onboarded";
}

// What the site knows about each user document, in the same order.
export async function studentFacts(users) {
  const [evaluations, stats, roster] = await Promise.all([
    evaluateManyMilestones(users),
    leetcodeStats(users.map((u) => u._id)),
    RosterEntry.find({ email: { $in: users.map((u) => u.email) } }).lean(),
  ]);
  const rosterOf = new Map(roster.map((r) => [r.email, r]));

  return users.map((user) => {
    const id = String(user._id);
    return {
      user,
      evaluation: evaluations.get(id),
      lc: stats.get(id),
      onRoster: rosterOf.get(user.email),
      handle: user.connectedPlatforms?.find((p) => p.platform === "leetcode"),
    };
  });
}

// One progress row per user document, in the same order.
export async function progressRows(users) {
  return (await studentFacts(users)).map(({ user, evaluation, lc, onRoster, handle }) => {
    return {
      _id: user._id,
      username: user.username,
      fullname: user.fullname || onRoster?.fullname || "",
      email: user.email,
      enrollmentNo: onRoster?.enrollmentNo || "",
      group: onRoster?.group || "",
      graduationYear: user.education?.graduationYear ?? onRoster?.graduationYear ?? null,
      status: statusOf(user, handle),
      onboarded: Boolean(user.onboardingCompletedAt),
      leetcode: handle ? { handle: handle.username, verified: Boolean(handle.isVerified) } : null,
      totalQuestions: lc?.stats?.totalQuestions ?? null,
      easy: lc?.stats?.easySolved ?? null,
      medium: lc?.stats?.mediumSolved ?? null,
      hard: lc?.stats?.hardSolved ?? null,
      currentRating: lc?.stats?.contestRating ?? null,
      peakRating: lc?.peakRating ?? null,
      predicted: evaluation.predicted,
      actual: evaluation.actual,
      readyFor: readyLevel(evaluation),
      bestEventPercent: evaluation.bestEventPercent,
      lastActiveAt: lc?.lastActiveAt ?? null,
      lastSyncedAt: lc?.lastSyncedAt ?? null,
    };
  });
}

export async function findStudents(match, { skip = 0, limit = 0 } = {}) {
  return User.find(match).select(PROGRESS_FIELDS).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean();
}

// Ids of the matching students who can be passed right now. Only verified
// accounts can be ready, so nobody else is worked out.
export async function readyStudentIds(match) {
  const verified = { connectedPlatforms: { $elemMatch: { platform: "leetcode", isVerified: true } } };
  const users = await User.find({ $and: [match, verified] }).select("connectedPlatforms").lean();
  const evaluations = await evaluateManyMilestones(users);
  return users.filter((u) => readyLevel(evaluations.get(String(u._id)))).map((u) => u._id);
}

// Students on the uploaded list who have no account yet.
export async function notJoined() {
  return RosterEntry.aggregate([
    { $lookup: { from: User.collection.name, localField: "email", foreignField: "email", as: "account" } },
    { $match: { account: { $size: 0 } } },
    { $sort: { group: 1, email: 1 } },
    { $project: { _id: 0, email: 1, enrollmentNo: 1, fullname: 1, group: 1, graduationYear: 1 } },
  ]);
}

const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : "");

// Everyone in one file: students with an account, then those still to join.
export async function progressCsv() {
  const [levels, rows, missing] = await Promise.all([
    getMilestoneLevels(),
    findStudents({ role: "student" }).then(progressRows),
    notJoined(),
  ]);
  const scores = levels.flatMap((l) =>
    l.criteria
      .filter((c) => c.type === "event_score")
      .map((c) => ({ title: `M${l.level} ${c.eventKind} %`, key: `${l.level}:${c.eventKind}` })),
  );
  const columns = [
    ["Name", (r) => r.fullname],
    ["Email", (r) => r.email],
    ["Enrollment no", (r) => r.enrollmentNo],
    ["Group", (r) => r.group],
    ["Batch", (r) => batchLabel(r.graduationYear)],
    ["Status", (r) => r.status],
    ["LeetCode", (r) => r.leetcode?.handle],
    ["Questions", (r) => r.totalQuestions],
    ["Easy", (r) => r.easy],
    ["Medium", (r) => r.medium],
    ["Hard", (r) => r.hard],
    ["Current rating", (r) => r.currentRating],
    ["Peak rating", (r) => r.peakRating],
    ["Predicted milestone", (r) => r.predicted],
    ["Achieved milestone", (r) => r.actual],
    ...scores.map(({ title, key }) => [title, (r) => r.bestEventPercent?.[key]]),
    ["Last active on LeetCode", (r) => day(r.lastActiveAt)],
    ["Last synced", (r) => day(r.lastSyncedAt)],
  ];
  const all = [...rows, ...missing.map((m) => ({ ...m, status: "Not joined" }))];
  return {
    count: all.length,
    csv: toCsv(columns.map(([title]) => title), all.map((r) => columns.map(([, read]) => read(r)))),
  };
}
