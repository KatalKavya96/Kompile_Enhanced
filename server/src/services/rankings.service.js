import { User, PlatformProfile } from "../models/user.models.js";
import { MilestoneAward } from "../models/milestone.models.js";
import { getMilestoneLevels } from "./milestone.service.js";

// Pod leaderboards. Only onboarded students with a VERIFIED LeetCode account
// are ranked, using the stats of that exact handle, so nobody can climb with
// someone else's account.
export const RANKING_METRICS = {
  questions: { label: "Questions solved", value: (r) => r.questions },
  peakRating: { label: "Peak contest rating", value: (r) => r.peakRating },
  rating: { label: "Current contest rating", value: (r) => r.rating },
  milestone: { label: "Milestone", value: (r) => r.milestone },
};

const CACHE_TTL_MS = Number(process.env.LEADERBOARD_CACHE_MS ?? 60_000);
const cache = new Map(); // key -> { at, rows }

export function clearRankingsCache() {
  cache.clear();
}

// Standard competition ranking: equal values share a rank (1, 2, 2, 4).
// Ties on the main value are broken for ORDER only by a secondary value and
// then username, so the list is stable between requests.
export function rankRows(rows, metric) {
  const value = RANKING_METRICS[metric].value;
  const secondary = metric === "milestone" ? (r) => -(r.milestoneAt ?? Infinity) : (r) => r.questions ?? 0;
  const sorted = rows
    .filter((r) => value(r) != null)
    .sort((a, b) =>
      (value(b) - value(a)) ||
      (secondary(b) - secondary(a)) ||
      a.username.localeCompare(b.username),
    );
  let rank = 0;
  let prev;
  return sorted.map((r, i) => {
    const v = value(r);
    if (i === 0 || v !== prev) rank = i + 1;
    prev = v;
    return { ...r, rank, value: v };
  });
}

export async function loadRows({ year = null, level = null, userIds = null } = {}) {
  const userMatch = {
    role: "student",
    onboardingCompletedAt: { $ne: null },
    connectedPlatforms: { $elemMatch: { platform: "leetcode", isVerified: true } },
  };
  if (year) userMatch["education.graduationYear"] = year;
  if (userIds) userMatch._id = { $in: userIds };

  const users = await User.find(userMatch)
    .select("username fullname avatar education.graduationYear connectedPlatforms")
    .lean();
  if (!users.length) return [];
  const ids = users.map((u) => u._id);

  const [profiles, awards] = await Promise.all([
    PlatformProfile.find({ userId: { $in: ids }, platform: "leetcode", syncStatus: { $ne: "pending" } })
      .select("userId handle peakRating stats.totalQuestions stats.contestRating")
      .lean(),
    MilestoneAward.aggregate([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: "$userId", level: { $max: "$level" }, count: { $sum: 1 }, lastAt: { $max: "$awardedAt" } } },
    ]),
  ]);
  const profileBy = new Map(profiles.map((p) => [String(p.userId), p]));
  const awardBy = new Map(awards.map((a) => [String(a._id), a]));

  const rows = [];
  for (const u of users) {
    const handle = u.connectedPlatforms.find((p) => p.platform === "leetcode")?.username;
    const p = profileBy.get(String(u._id));
    const sameHandle = p && handle && p.handle?.toLowerCase() === handle.toLowerCase();
    const a = awardBy.get(String(u._id));
    // Awards are earned in order, so the count is the achieved level.
    const milestone = a ? Math.min(a.level, a.count) : 0;
    if (level != null && milestone !== level) continue;
    rows.push({
      userId: u._id,
      username: u.username,
      fullname: u.fullname || "",
      avatar: u.avatar?.url || null,
      graduationYear: u.education?.graduationYear ?? null,
      leetcode: handle,
      questions: sameHandle ? p.stats?.totalQuestions ?? 0 : 0,
      peakRating: sameHandle && p.peakRating != null ? p.peakRating : null,
      rating: sameHandle && p.stats?.contestRating ? Math.round(p.stats.contestRating) : null,
      milestone,
      milestoneAt: a?.lastAt ? new Date(a.lastAt).getTime() : null,
    });
  }
  return rows;
}

export async function getRankings({ metric = "questions", year = null, level = null, page = 1, limit = 25, userId = null }) {
  const key = JSON.stringify([metric, year, level]);
  let entry = cache.get(key);
  if (!entry || Date.now() - entry.at > CACHE_TTL_MS) {
    const ranked = rankRows(await loadRows({ year, level }), metric);
    entry = { at: Date.now(), rows: ranked };
    cache.set(key, entry);
  }

  const levels = await getMilestoneLevels();
  const badgeFor = (lvl) => {
    const l = levels.find((x) => x.level === lvl);
    return l ? { level: l.level, name: l.name, color: l.color } : null;
  };
  const view = ({ milestoneAt, userId: id, ...r }) => ({ ...r, userId: id, badge: badgeFor(r.milestone) });

  const start = (page - 1) * limit;
  const me = userId ? entry.rows.find((r) => String(r.userId) === String(userId)) : null;
  return {
    metric,
    total: entry.rows.length,
    page,
    limit,
    updatedAt: new Date(entry.at),
    entries: entry.rows.slice(start, start + limit).map(view),
    me: me ? view(me) : null,
  };
}
