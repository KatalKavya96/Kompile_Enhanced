import { counts } from "../config/attendance.js";
import { badgeName, badgeRank } from "../config/contestBadges.js";

// Pure milestone rules: no database, so every rule is unit-tested.
//
// input = {
//   levels: [{ level, name, criteria: [...] }],
//   leetcode: { verified, totalQuestions, peakRating, peakBadge },
//   sheets: { [slug]: { done, total } },
//   bestEventPercent: { "<level>:<kind>": percent },   // best attempt
//   eventAttempts: { "<level>:<kind>": { average, attempts } }, // for display only
//   awardedLevels: [1, 2],
// }
export function evaluateCriterion(c, input, level) {
  const lc = input.leetcode || {};
  switch (c.type) {
    case "questions_total": {
      const current = lc.verified ? lc.totalQuestions || 0 : 0;
      return { current, target: c.min, met: Boolean(lc.verified) && current >= c.min };
    }
    case "peak_rating": {
      const current = lc.verified ? lc.peakRating ?? null : null;
      return { current, target: c.min, met: current != null && current >= c.min };
    }
    case "sheet_complete": {
      const s = input.sheets?.[c.sheetSlug];
      if (!s || !s.total) return { current: 0, target: null, met: false, unavailable: true };
      return { current: s.done, target: s.total, met: s.done >= s.total };
    }
    case "contest_badge": {
      // A higher badge covers a lower one, because LeetCode shows only one.
      const rank = lc.verified ? lc.peakBadge || 0 : 0;
      return { current: badgeName(rank), target: c.badge, met: rank >= badgeRank(c.badge) };
    }
    case "admin_check":
      // Only the award says it was done, so until then it counts as left to do.
      return { current: null, target: null, met: Boolean(input.awardedLevels?.includes(level)) };
    case "event_score": {
      const key = `${level}:${c.eventKind}`;
      const current = input.bestEventPercent?.[key] ?? null;
      return { ...input.eventAttempts?.[key], current, target: c.minPercent, met: current != null && current >= c.minPercent };
    }
    default:
      return { current: null, target: null, met: false, unavailable: true };
  }
}

export function evaluateMilestones(input) {
  const levels = [...(input.levels || [])].sort((a, b) => a.level - b.level);
  const awarded = new Set(input.awardedLevels || []);

  // Awards are permanent and sequential in practice; actual is the highest
  // level such that every level up to it is awarded.
  let actual = 0;
  for (const l of levels) {
    if (awarded.has(l.level)) actual = l.level;
    else break;
  }

  let predicted = 0;
  let predictedChainIntact = true;
  const results = levels.map((l) => {
    const criteria = (l.criteria || []).map((c) => ({
      type: c.type,
      stage: c.stage,
      ...(c.eventKind && { eventKind: c.eventKind }),
      label: c.label || c.type,
      ...evaluateCriterion(c, input, l.level),
    }));
    const predictedCriteria = criteria.filter((c) => c.stage === "predicted");
    // A level with no LeetCode criteria becomes reachable only
    // once the level before it is actually awarded.
    const predictedMet = predictedCriteria.length
      ? predictedCriteria.every((c) => c.met)
      : l.level === levels[0].level || awarded.has(levels[levels.indexOf(l) - 1].level);
    // An admin check can't hold up a request: approving it is the check.
    const validationMet = criteria.filter((c) => c.stage === "validation" && c.type !== "admin_check").every((c) => c.met);
    const isAwarded = awarded.has(l.level);

    // Predicted climbs through awarded levels and levels whose predicted
    // criteria are met, without gaps.
    if (predictedChainIntact && (isAwarded || predictedMet)) predicted = l.level;
    else predictedChainIntact = false;

    return { level: l.level, name: l.name, color: l.color, awarded: isAwarded, predictedMet, validationMet, criteria };
  });

  const next = results.find((r) => !r.awarded) || null;
  const canSubmit =
    Boolean(input.leetcode?.verified) &&
    next != null &&
    next.level === actual + 1 &&
    next.predictedMet &&
    next.validationMet;

  return { actual, predicted: Math.max(predicted, actual), nextLevel: next?.level ?? null, canSubmit, levels: results };
}

// Groups a student's events, as described below, for the profile: one section
// per milestone and one for OA mocks. `held` counts every event held; the
// average covers only the ones with a score, because NA is never a zero, and
// leaves out milestone attempts from home, which don't count. A
// milestone lists each kind it asks for or has held; passMark is null when the
// kind isn't a requirement. `levels` is the evaluation from evaluateMilestones.
export function scoreSections(events, levels) {
  const summary = (rows) => {
    const percents = rows.filter((e) => e.score != null && counts(e)).map((e) => (e.score / e.maxScore) * 100);
    const average = percents.length ? percents.reduce((sum, p) => sum + p, 0) / percents.length : null;
    const round = (p) => (p == null ? null : Math.round(p * 100) / 100);
    return { held: rows.length, taken: percents.length, average: round(average), highest: percents.length ? round(Math.max(...percents)) : null };
  };
  const oa = events.filter((e) => e.kind === "oa");
  return {
    milestones: levels.map(({ level, name, criteria }) => {
      const rows = events.filter((e) => e.level === level);
      const passMark = (kind) => criteria.find((c) => c.type === "event_score" && c.eventKind === kind)?.target ?? null;
      const kinds = ["contest", "mock"].map((kind) => ({ kind, passMark: passMark(kind), ...summary(rows.filter((e) => e.kind === kind)) }));
      return { level, name, kinds: kinds.filter((k) => k.held || k.passMark != null), events: rows };
    }),
    oa: { ...summary(oa), events: oa },
  };
}

// What a classmate sees: each milestone's average, and nothing it was made from.
// One result's average is that mark, so there is none below two. It is a whole
// number, because comparing exact averages before and after a contest would give
// that contest's mark. Mock OAs are left out.
const SHARED_FROM = 2;
export function sharedAverages(events, levels) {
  return scoreSections(events, levels).milestones.map(({ level, name, kinds }) => ({
    level,
    name,
    averages: kinds
      .filter((k) => k.taken >= SHARED_FROM)
      .map(({ kind, average }) => ({ kind, average: Math.round(average) })),
  }));
}

// What a student sees for each contest or mock that has been held, with or
// without a score of their own. `events` hold { _id, level, kind, title,
// maxScore, resultsFinal, score, attendance } where score is null when there is none.
// `levels` is the evaluation from evaluateMilestones.
//
// status: "scored"
//         "at_home"           a score that doesn't count, as it was taken at home
//         "absent"            the results mark the student absent
//         "pending"           no score yet, results still coming in
//         "missing"           no score, and the results are all in
//         "not_eligible"      the level before wasn't passed
//         "not_eligible_yet"  the same, but a result that could change it is
//                             still to come; waitingFor names it when known
export function describeEvents(events, levels) {
  const levelOf = new Map(levels.map((l) => [l.level, l]));

  const eligibility = (level) => {
    const previous = levelOf.get(level - 1);
    if (!previous || previous.awarded) return null;
    let waiting = null;
    for (const c of previous.criteria.filter((x) => x.type === "event_score" && !x.met)) {
      const held = events.filter((e) => e.level === previous.level && e.kind === c.eventKind);
      const open = held.find((e) => e.score == null && e.attendance !== "absent" && !e.resultsFinal);
      if (held.length && !open) return { status: "not_eligible" };
      waiting ??= { status: "not_eligible_yet", waitingFor: open?.title ?? null };
    }
    return waiting;
  };

  return events.map((event) => {
    if (event.attendance === "absent") return { ...event, status: "absent" };
    if (event.score != null) return { ...event, status: counts(event) ? "scored" : "at_home" };
    return { ...event, ...(eligibility(event.level) ?? { status: event.resultsFinal ? "missing" : "pending" }) };
  });
}
