import { counts } from "../config/attendance.js";
import { EventScore, HeldScore, MilestoneEvent } from "../models/milestone.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { User } from "../models/user.models.js";
import { scorePercent } from "./heldScore.service.js";

// Highest and average percentage for each key, one entry per attempt that
// counts. Both are null for someone with none.
function summarise(attempts, kind) {
  const byKey = Map.groupBy(attempts.filter(({ attendance }) => counts({ attendance, kind })), (a) => a.key);
  return (key) => {
    const percents = (byKey.get(key) ?? []).map((a) => a.percent);
    if (!percents.length) return { highest: null, average: null, attempts: 0 };
    const average = percents.reduce((sum, p) => sum + p, 0) / percents.length;
    return { highest: Math.max(...percents), average: Math.round(average * 100) / 100, attempts: percents.length };
  };
}

// Everyone with a score on this event, best first. Highest and average cover
// every attempt at the same level and kind, since that is what counts. Students
// who haven't joined come from the held scores.
export async function eventResults({ _id, level, kind }) {
  const events = await MilestoneEvent.find({ level, kind }).select("maxScore").lean();
  const maxOf = new Map(events.map((e) => [String(e._id), e.maxScore]));
  const [scores, held] = await Promise.all([
    EventScore.find({ eventId: _id }).select("userId score attendance").lean(),
    HeldScore.find({ eventId: _id }).select("email score attendance").lean(),
  ]);
  const userIds = scores.map((s) => s.userId);
  const [users, allScores, allHeld] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select("username fullname email").lean(),
    EventScore.find({ userId: { $in: userIds }, level, kind }).select("userId percent attendance").lean(),
    HeldScore.find({ email: { $in: held.map((h) => h.email) }, eventId: { $in: events.map((e) => e._id) } }).lean(),
  ]);
  const userOf = new Map(users.map((u) => [String(u._id), u]));
  const ofUser = summarise(allScores.map((s) => ({ key: String(s.userId), percent: s.percent, attendance: s.attendance })), kind);
  const ofEmail = summarise(allHeld.map((h) => ({ key: h.email, percent: scorePercent(h.score, maxOf.get(String(h.eventId))), attendance: h.attendance })), kind);

  const listed = await RosterEntry.find({ email: { $in: [...users, ...held].map((r) => r.email) } })
    .select("email fullname enrollmentNo")
    .lean();
  const listedOf = new Map(listed.map((r) => [r.email, r]));
  const enrollmentNo = (email) => listedOf.get(email)?.enrollmentNo ?? null;

  return [
    ...scores.filter((s) => userOf.has(String(s.userId))).map((s) => {
      const { username, fullname, email } = userOf.get(String(s.userId));
      return { email, enrollmentNo: enrollmentNo(email), name: fullname || username, joined: true, score: s.score, attendance: s.attendance ?? "unknown", ...ofUser(String(s.userId)) };
    }),
    ...held.map((h) => ({ email: h.email, enrollmentNo: enrollmentNo(h.email), name: listedOf.get(h.email)?.fullname || "", joined: false, score: h.score, attendance: h.attendance ?? "unknown", ...ofEmail(h.email) })),
  ].sort((a, b) => (b.highest ?? -1) - (a.highest ?? -1) || a.email.localeCompare(b.email));
}
