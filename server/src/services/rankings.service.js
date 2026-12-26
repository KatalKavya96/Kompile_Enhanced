import { User, PlatformProfile } from "../models/user.models.js";
import { MilestoneAward } from "../models/milestone.models.js";
import { getMilestoneLevels } from "./milestone.service.js";
import { onlyAllowed } from "./listAccess.service.js";
import { remember } from "../utils/remember.js";

// The pod leaderboard lists everyone who may use the site, admins included, because
// pod leads are students too. LeetCode numbers count towards a rank only once the
// account is verified; until then anyone could type a stranger's username and come
// first. They are still shown, marked `verified: false`. Room boards leave
// unverified students out.
const proven = (r, value) => (r.verified ? value : null);
export const RANKING_METRICS = {
  milestone: { label: "Milestone, then questions", value: (r) => r.milestone, tiebreak: (r) => proven(r, r.questions) ?? 0 },
  questions: { label: "Questions solved", value: (r) => proven(r, r.questions) },
  peakRating: { label: "Peak contest rating", value: (r) => proven(r, r.peakRating) },
  rating: { label: "Current contest rating", value: (r) => proven(r, r.rating) },
};

const CACHE_TTL_MS = Number(process.env.LEADERBOARD_CACHE_MS ?? 60_000);
// Everyone's rows; filters and order are applied per request.
const everyone = remember(async () => ({ at: Date.now(), rows: await loadRows() }), CACHE_TTL_MS);
export const clearRankingsCache = () => everyone.clear();

// Standard competition ranking: equal students share a rank (1, 2, 2, 4). A
// metric's `tiebreak` counts towards the rank. After that, questions and then
// username only settle the order, so the list is stable between requests.
// Students without a value (no contest rating yet, or not verified) come last with no rank, or
// are left out with `rankedOnly`.
export function rankRows(rows, metric, { rankedOnly = false } = {}) {
  const { value, tiebreak = () => 0 } = RANKING_METRICS[metric];
  const byName = (a, b) => ((b.questions ?? 0) - (a.questions ?? 0)) || a.username.localeCompare(b.username);
  const sorted = rows
    .filter((r) => value(r) != null)
    .sort((a, b) => (value(b) - value(a)) || (tiebreak(b) - tiebreak(a)) || byName(a, b));
  let rank = 0;
  const ranked = sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || value(prev) !== value(r) || tiebreak(prev) !== tiebreak(r)) rank = i + 1;
    return { ...r, rank, value: value(r) };
  });
  if (rankedOnly) return ranked;
  const unranked = rows.filter((r) => value(r) == null).sort(byName);
  return [...ranked, ...unranked.map((r) => ({ ...r, rank: null, value: null }))];
}

// `verifiedOnly` keeps to onboarded students with a verified LeetCode account.
export async function loadRows({ userIds = null, verifiedOnly = false } = {}) {
  // An unconfirmed email address isn't an account yet: nobody can sign in to it.
  const userMatch = verifiedOnly
    ? {
        role: "student",
        onboardingCompletedAt: { $ne: null },
        connectedPlatforms: { $elemMatch: { platform: "leetcode", isVerified: true } },
      }
    : { isEmailVerified: true };
  if (userIds) userMatch._id = { $in: userIds };

  const users = await User.find(await onlyAllowed(userMatch))
    .select("username fullname role avatar education.graduationYear connectedPlatforms")
    .lean();
  if (!users.length) return [];
  const ids = users.map((u) => u._id);

  const [profiles, awards] = await Promise.all([
    PlatformProfile.find({ userId: { $in: ids }, platform: "leetcode", syncStatus: { $ne: "pending" } })
      .select("userId handle peakRating stats.totalQuestions stats.contestRating")
      .lean(),
    MilestoneAward.aggregate([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: "$userId", level: { $max: "$level" }, count: { $sum: 1 } } },
    ]),
  ]);
  const profileBy = new Map(profiles.map((p) => [String(p.userId), p]));
  const awardBy = new Map(awards.map((a) => [String(a._id), a]));

  const rows = [];
  for (const u of users) {
    const leetcode = u.connectedPlatforms?.find((p) => p.platform === "leetcode");
    const handle = leetcode?.username;
    const p = profileBy.get(String(u._id));
    const sameHandle = p && handle && p.handle?.toLowerCase() === handle.toLowerCase();
    const a = awardBy.get(String(u._id));
    // Awards are earned in order, so the count is the achieved level.
    const milestone = a ? Math.min(a.level, a.count) : 0;
    rows.push({
      userId: u._id,
      username: u.username,
      fullname: u.fullname || "",
      avatar: u.avatar?.url || null,
      graduationYear: u.education?.graduationYear ?? null,
      leetcode: handle ?? null,
      lccAdmin: u.role === "admin",
      verified: Boolean(leetcode?.isVerified),
      questions: sameHandle ? p.stats?.totalQuestions ?? 0 : 0,
      peakRating: sameHandle && p.peakRating != null ? p.peakRating : null,
      rating: sameHandle && p.stats?.contestRating ? Math.round(p.stats.contestRating) : null,
      milestone,
    });
  }
  return rows;
}

// A student's place among everyone in the same batch, in the leaderboard's
// default order. It reads the leaderboard's saved rows, so opening a profile
// doesn't rank the pod again. Null without a batch or a confirmed account.
export async function batchRank(userId) {
  const { rows } = await everyone();
  const me = rows.find((r) => String(r.userId) === String(userId));
  if (me?.graduationYear == null) return null;
  const { value, tiebreak } = RANKING_METRICS.milestone;
  const batch = rows.filter((r) => r.graduationYear === me.graduationYear);
  const ahead = batch.filter((r) => value(r) > value(me) || (value(r) === value(me) && tiebreak(r) > tiebreak(me)));
  return { rank: ahead.length + 1, total: batch.length };
}

export async function getRankings({
  metric = "milestone",
  year = null,
  level = null,
  verified = null,
  minQuestions = null,
  minPeak = null,
  page = 1,
  limit = 25,
  userId = null,
}) {
  const { at, rows } = await everyone();

  const matching = rows.filter((r) =>
    (year == null || r.graduationYear === year) &&
    (verified == null || r.verified === verified) &&
    (minQuestions == null || r.questions >= minQuestions) &&
    (minPeak == null || (r.peakRating ?? 0) >= minPeak));
  // How many students each milestone button would show with the other filters on.
  const byLevel = {};
  for (const r of matching) byLevel[r.milestone] = (byLevel[r.milestone] ?? 0) + 1;
  const ranked = rankRows(level == null ? matching : matching.filter((r) => r.milestone === level), metric);

  const levels = await getMilestoneLevels();
  const badgeFor = (lvl) => {
    const l = levels.find((x) => x.level === lvl);
    return l ? { level: l.level, name: l.name, color: l.color } : null;
  };
  const view = (r) => ({ ...r, badge: badgeFor(r.milestone) });

  const start = (page - 1) * limit;
  const me = userId ? ranked.find((r) => String(r.userId) === String(userId)) : null;
  return {
    metric,
    total: ranked.length,
    counts: { all: matching.length, byLevel },
    page,
    limit,
    updatedAt: new Date(at),
    entries: ranked.slice(start, start + limit).map(view),
    me: me ? view(me) : null,
  };
}
