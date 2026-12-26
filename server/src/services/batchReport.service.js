import { counts } from "../config/attendance.js";
import { PlatformProfile } from "../models/user.models.js";
import { assignmentReport } from "./assignment.service.js";
import { loadBatch, placeOf, stageName, stepsOf } from "./dropOff.service.js";

const round = (n) => Math.round(n * 100) / 100;

const REASONS = {
  absent: "Absent",
  home: "Only took it from home",
  none: "No result",
  stopped: "Missed the latest one",
  tried: "Sat the latest one",
};
const stopLabel = (stage, step) => `${step === "sit" ? "Didn't sit" : "Didn't pass"} the ${stageName(stage)}`;

function median(sorted) {
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// How everyone did in one contest, mock or OA, whether or not they still needed
// it. `took` has the results that count, so one from home only counts in an OA.
// `bands` has the number of them in each ten percent, 0-9 up to 90-100.
export function eventSummary(event, students) {
  const { _id, level, kind, title, heldAt, maxScore, resultsFinal } = event;
  const summary = { _id, level, kind, title, heldAt, maxScore, resultsFinal, took: 0, present: 0, home: 0, unknown: 0, absent: 0, none: 0 };
  const percents = [];
  for (const { results } of students) {
    const result = results.get(String(_id));
    const attendance = placeOf(result);
    summary[attendance ?? "none"] += 1;
    if (attendance && counts({ attendance, kind })) percents.push(result.percent);
  }
  percents.sort((a, b) => a - b);
  summary.took = percents.length;
  // With a single result, these would be that one student's mark.
  const show = percents.length > 1;
  const bands = Array(10).fill(0);
  if (show) for (const p of percents) bands[Math.min(9, Math.floor(p / 10))] += 1;
  return {
    ...summary,
    average: show ? round(percents.reduce((sum, p) => sum + p, 0) / percents.length) : null,
    median: show ? round(median(percents)) : null,
    highest: show ? percents.at(-1) : null,
    bands,
  };
}

// The batch in totals only. It has no names, so its PDF can be passed on.
// Counts come from the same place as the Drop-off page, so the two agree.
function summarise({ levels, events, students, total, stages, stops }) {
  const firstPasses = new Map(stages.flatMap((s) => s.events.map((e) => [String(e._id), e.passed])));
  const stopped = [...stops.values()];
  return {
    generatedAt: new Date(),
    total,
    joined: students.filter((s) => s.userId).length,
    verified: students.filter((s) => s.leetcode?.isVerified).length,
    steps: stepsOf({ total, stages }),
    stages: stages.map(({ id, level, kind, passMark, sat, passed, outside }) => ({ id, level, kind, passMark, sat, passed, outside })),
    stops: stages.flatMap((stage) => ["sit", "pass"].map((step) => {
      const here = stopped.filter((s) => s.stage === stage.id && s.step === step);
      return {
        id: `${stage.id}:${step}`,
        label: stopLabel(stage, step),
        count: here.length,
        reasons: Object.entries(REASONS)
          .map(([id, label]) => ({ id, label, count: here.filter((s) => s.reason === id).length }))
          .filter((r) => r.count),
      };
    })).filter((s) => s.count),
    // Null for an OA, which has no pass mark.
    events: events.map((e) => ({ ...eventSummary(e, students), firstPasses: firstPasses.get(String(e._id)) ?? null })),
    awards: levels.map(({ level, name }) => ({ level, name, count: students.filter((s) => s.awarded.has(level)).length })),
  };
}

export const batchReport = async () => summarise(await loadBatch());

// The same totals plus a row for every student, for admins only.
export async function studentReport() {
  const [batch, assignments] = await Promise.all([loadBatch(), assignmentReport()]);
  const { events, students, stages, stops } = batch;
  const profiles = await PlatformProfile.find({ userId: { $in: students.flatMap((s) => s.userId ?? []) }, platform: "leetcode" })
    .select("userId stats.totalQuestions peakRating")
    .lean();
  const profileOf = new Map(profiles.map((p) => [String(p.userId), p]));
  const assignmentsOf = new Map(assignments.students.map((s) => [s.email, s.all.done]));
  const stageOf = new Map(stages.map((s) => [s.id, s]));

  const rows = students.map((s) => {
    const profile = profileOf.get(String(s.userId));
    const stop = stops.get(s.key);
    const best = (stage) => {
      const percents = events.flatMap((e) => {
        const result = e.level === stage.level && e.kind === stage.kind && s.results.get(String(e._id));
        return result && counts({ attendance: placeOf(result), kind: e.kind }) ? [result.percent] : [];
      });
      return percents.length ? Math.max(...percents) : null;
    };
    return {
      name: s.name,
      email: s.email,
      enrollmentNo: s.enrollmentNo,
      group: s.group,
      graduationYear: s.graduationYear,
      joined: Boolean(s.userId),
      leetcode: s.leetcode?.username ?? "",
      verified: Boolean(s.leetcode?.isVerified),
      questions: profile?.stats?.totalQuestions ?? null,
      peakRating: profile?.peakRating ?? null,
      assignments: assignmentsOf.get(s.email) ?? null,
      milestone: Math.max(0, ...s.awarded),
      stop: stop ? stopLabel(stageOf.get(stop.stage), stop.step) : "Passed everything held so far",
      reason: stop ? REASONS[stop.reason] : "",
      // An absence is stored with a score of 0, which isn't a mark.
      results: events.map((e) => {
        const result = s.results.get(String(e._id));
        const attendance = placeOf(result);
        return { score: attendance && attendance !== "absent" ? result.score : null, attendance };
      }),
      best: stages.map(best),
    };
  });
  rows.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  return { report: summarise(batch), students: rows };
}
