import { AssignmentProgress } from "../models/assignmentProgress.models.js";
import { PlatformProfile } from "../models/user.models.js";
import { assignments, findProblem } from "../config/assignments.js";
import { topicOf, topicStrengths } from "../config/practiceTopics.js";
import { REVISIONS, dueDay, indiaDay, isDue, lastDone, setRevised } from "./revision.js";

const PER_DAY = 3;
const EASIEST_FIRST = ["easy", "medium", "hard"];

const homeOf = new Map(assignments.flatMap((a) => a.problems.map((p) => [p.key, a])));
const isDirect = (p) => p.priority === "direct";

// Problems to revise, most useful first: asked in a Juspay OA, then longest overdue.
function dueForRevision(solved, now) {
  return Object.keys(solved)
    .filter((key) => findProblem(key) && isDue(solved[key], now))
    .sort((a, b) => isDirect(findProblem(b)) - isDirect(findProblem(a)) || dueDay(solved[a]) - dueDay(solved[b]) || a.localeCompare(b));
}

// Unsolved problems in the order to suggest them. The weakest topic opens with a
// warm-up and then one asked in a Juspay OA; after those, Juspay ones from the next
// topics. Topics suggested last time go to the back of the queue.
function newProblems(solved, strengths, restingTopics) {
  const unsolved = assignments.flatMap((a) => a.problems.filter((p) => !solved[p.key]).map((p) => ({ ...p, optional: a.optional })));
  const required = unsolved.filter((p) => !p.optional);
  const pending = (required.length ? required : unsolved)
    .sort((a, b) => EASIEST_FIRST.indexOf(a.difficulty) - EASIEST_FIRST.indexOf(b.difficulty));

  const topics = [...new Set(pending.map(topicOf))].sort(
    (a, b) => restingTopics.has(a) - restingTopics.has(b) || (strengths?.[a] ?? 0) - (strengths?.[b] ?? 0),
  );
  const first = (topic, keep) => pending.find((p) => topicOf(p) === topic && keep(p));
  const suggested = [
    first(topics[0], (p) => !isDirect(p)),
    ...topics.map((topic) => first(topic, isDirect)),
    ...topics.flatMap((topic) => pending.filter((p) => topicOf(p) === topic)),
  ].filter(Boolean);
  return [...new Set(suggested.map((p) => p.key))];
}

// Three problems for one day: [{ key, kind: "new" | "revise" }]. One is a revision
// when any is due, and all of them can be once nothing new is left.
export function pickForDay({ solved, strengths, previous = [], now }) {
  const due = dueForRevision(solved, now);
  const restingTopics = new Set(
    previous.filter(({ key, kind }) => kind === "new" && findProblem(key)).map(({ key }) => topicOf(findProblem(key))),
  );
  const fresh = newProblems(solved, strengths, restingTopics).slice(0, PER_DAY - Math.min(due.length, 1));
  return [
    ...fresh.map((key) => ({ key, kind: "new" })),
    ...due.slice(0, PER_DAY - fresh.length).map((key) => ({ key, kind: "revise" })),
  ];
}

const countRevisions = (entry) => entry?.revisions?.length ?? 0;

function describe({ key, kind }, solved, strengths, now) {
  const problem = findProblem(key);
  const entry = solved[key];
  const { title, section } = homeOf.get(key);
  const topic = topicOf(problem);
  const shared = { ...problem, kind, topic, assignment: { title, section } };
  if (kind === "new") {
    return { ...shared, done: Boolean(entry), verified: Boolean(entry?.verified), topicSolved: strengths?.[topic] ?? null };
  }
  const done = !isDue(entry, now); // it was due when it was picked
  const before = done ? (entry.revisions.at(-2) ?? entry.at) : lastDone(entry);
  return {
    ...shared,
    done,
    verified: false,
    revision: { number: Math.min(countRevisions(entry) + (done ? 0 : 1), REVISIONS), of: REVISIONS, daysAgo: indiaDay(now) - indiaDay(before) },
  };
}

// Picked on the student's first visit of the day and then saved, so the list stays
// the same until midnight in India, and later visits cost one read.
export async function studentToday(userId, now = new Date()) {
  const progress = await AssignmentProgress.findById(userId).lean();
  const solved = progress?.solved ?? {};
  const day = indiaDay(now);
  let today = progress?.today;

  if (today?.day !== day) {
    const profile = await PlatformProfile.findOne({ userId, platform: "leetcode", lastSyncedAt: { $ne: null } }).select("topicAnalysis").lean();
    const strengths = profile ? topicStrengths(profile.topicAnalysis ?? []) : null;
    today = { day, strengths, picks: pickForDay({ solved, strengths, previous: today?.picks, now }) };
    await AssignmentProgress.updateOne({ _id: userId }, { $set: { today } }, { upsert: true });
  }

  // A pick is dropped if its problem left the config, or its solve was unticked.
  const picks = today.picks.filter(({ key, kind }) => homeOf.has(key) && (kind === "new" || solved[key]));
  return { problems: picks.map((pick) => describe(pick, solved, today.strengths, now)) };
}

export async function setRevision(userId, key, done, now = new Date()) {
  const entry = (await AssignmentProgress.findById(userId).lean())?.solved?.[key];
  if (!entry) return { done: false };
  const next = setRevised(entry, done, now);
  if (next !== entry) {
    const path = `solved.${key}`;
    await AssignmentProgress.updateOne({ _id: userId, [path]: { $exists: true } }, { $set: { [`${path}.revisions`]: next.revisions } });
  }
  return { done: !isDue(next, now) };
}
