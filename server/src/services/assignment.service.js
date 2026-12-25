import { User } from "../models/user.models.js";
import { AssignmentProgress } from "../models/assignmentProgress.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { ASSIGNMENT_TYPES, assignments, findProblem, requiredKeys } from "../config/assignments.js";
import { sameHandle } from "../utils/handles.js";
import { addSubmission } from "./revision.js";

const requiredDirect = [...requiredKeys].filter((key) => findProblem(key).priority === "direct");

const count = (keys, solved) => {
  const done = [...keys].filter((key) => solved[key]);
  return { done: done.length, verified: done.filter((key) => solved[key].verified).length, total: [...keys].length };
};

const summaryOf = (solved) => ({ all: count(requiredKeys, solved), direct: count(requiredDirect, solved) });

async function solvedBy(userId) {
  return (await AssignmentProgress.findById(userId).lean())?.solved ?? {};
}

export async function studentAssignments(userId) {
  const solved = await solvedBy(userId);
  return {
    summary: summaryOf(solved),
    types: ASSIGNMENT_TYPES,
    assignments: assignments.map(({ problems, ...assignment }) => ({
      ...assignment,
      problems: problems.map((p) => ({
        ...p,
        completed: Boolean(solved[p.key]),
        verified: Boolean(solved[p.key]?.verified),
      })),
    })),
  };
}

// Solved and total on the Juspay OA tab and on the Assignments tab. Optional
// problems aren't counted, as on those pages.
export async function sectionProgress(userId) {
  const solved = await solvedBy(userId);
  const inSection = (section) =>
    count(assignments.filter((a) => a.section === section && !a.optional).flatMap((a) => a.problems.map((p) => p.key)), solved);
  return { juspay: inSection("juspay-oa"), assignments: inSection("dsa-space") };
}

// A student's own tick. Never replaces a solve LeetCode has confirmed, and
// can't remove one. Returns the problem's state afterwards.
export async function setSelfReported(userId, key, completed) {
  const path = `solved.${key}`;
  if (completed) {
    await AssignmentProgress.updateOne(
      { _id: userId },
      [{ $set: { [path]: { $ifNull: [`$${path}`, { at: "$$NOW", verified: false }] } } }],
      { upsert: true, updatePipeline: true },
    );
  } else {
    await AssignmentProgress.updateOne({ _id: userId, [`${path}.verified`]: { $ne: true } }, { $unset: { [path]: 1 } });
  }
  const entry = (await solvedBy(userId))[key];
  return { completed: Boolean(entry), verified: Boolean(entry?.verified) };
}

// Confirms assignment problems found among a LeetCode account's recent accepted
// submissions: [{ titleSlug, solvedAt }]. Only a verified account counts, so
// typing in a friend's username confirms nothing. Solving one again when its
// revision is due marks that done. Returns how many problems changed.
export async function recordLeetcodeSolves(userId, username, submissions) {
  const found = submissions
    .map(({ titleSlug, solvedAt }) => ({ key: `lc-${titleSlug}`, solvedAt }))
    .filter(({ key }) => findProblem(key))
    .sort((a, b) => a.solvedAt - b.solvedAt);
  if (!found.length) return 0;

  const user = await User.findById(userId).select("connectedPlatforms").lean();
  const account = user?.connectedPlatforms?.find((p) => p.platform === "leetcode");
  if (!account?.isVerified || !sameHandle(account.username, username)) return 0;

  const solved = await solvedBy(userId);
  const updated = { ...solved };
  for (const { key, solvedAt } of found) updated[key] = addSubmission(updated[key], solvedAt);
  const changed = [...new Set(found.map(({ key }) => key))].filter((key) => updated[key] !== solved[key]);
  if (!changed.length) return 0;
  await AssignmentProgress.updateOne(
    { _id: userId },
    { $set: Object.fromEntries(changed.map((key) => [`solved.${key}`, updated[key]])) },
    { upsert: true },
  );
  return changed.length;
}

// Every onboarded student's counts, furthest behind first.
export async function assignmentReport() {
  const users = await User.find({ role: "student", onboardingCompletedAt: { $ne: null } })
    .select("username fullname email")
    .lean();
  const [progress, roster] = await Promise.all([
    AssignmentProgress.find({ _id: { $in: users.map((u) => u._id) } }).lean(),
    RosterEntry.find({ email: { $in: users.map((u) => u.email) } }).select("email fullname group").lean(),
  ]);
  const solvedOf = new Map(progress.map((p) => [String(p._id), p.solved ?? {}]));
  const rosterOf = new Map(roster.map((r) => [r.email, r]));

  const students = users.map((user) => {
    const solved = solvedOf.get(String(user._id)) ?? {};
    const listed = rosterOf.get(user.email);
    return {
      _id: user._id,
      name: user.fullname || listed?.fullname || user.username,
      email: user.email,
      group: listed?.group || "",
      ...summaryOf(solved),
      assignments: Object.fromEntries(assignments.map((a) => [a.slug, count(a.problems.map((p) => p.key), solved)])),
    };
  });
  students.sort((a, b) => a.all.done - b.all.done || a.name.localeCompare(b.name));
  return { assignments: assignments.map(({ slug, title }) => ({ slug, title })), students };
}
