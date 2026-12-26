import { describe, expect, it } from "vitest";
import { describeEvents, evaluateMilestones, scoreSections } from "../../src/services/milestone.evaluator.js";
import { DEFAULT_MILESTONE_LEVELS, LEETCODE_150_SLUG } from "../../src/config/milestoneDefaults.js";

const base = (over = {}) => ({
  levels: DEFAULT_MILESTONE_LEVELS,
  leetcode: { verified: true, totalQuestions: 0, peakRating: null },
  sheets: {},
  bestEventPercent: {},
  awardedLevels: [],
  ...over,
});

describe("milestone rules", () => {
  it("starts at zero", () => {
    const r = evaluateMilestones(base());
    expect(r).toMatchObject({ actual: 0, predicted: 0, nextLevel: 1, canSubmit: false });
  });

  it("predicts M1 at 150 questions but needs the Newton contest to submit", () => {
    const r = evaluateMilestones(base({ leetcode: { verified: true, totalQuestions: 150 } }));
    expect(r.predicted).toBe(1);
    expect(r.canSubmit).toBe(false);
    const ok = evaluateMilestones(base({ leetcode: { verified: true, totalQuestions: 150 }, bestEventPercent: { "1:contest": 70 } }));
    expect(ok.canSubmit).toBe(true);
  });

  it("uses a 70% cut-off: 69.99 fails, 70 passes", () => {
    const at = (p) => evaluateMilestones(base({ leetcode: { verified: true, totalQuestions: 200 }, bestEventPercent: { "1:contest": p } })).canSubmit;
    expect(at(69.99)).toBe(false);
    expect(at(70)).toBe(true);
  });

  it("ignores LeetCode numbers from an unverified account", () => {
    const r = evaluateMilestones(base({ leetcode: { verified: false, totalQuestions: 900, peakRating: 2400 }, bestEventPercent: { "1:contest": 100 } }));
    expect(r.predicted).toBe(0);
    expect(r.canSubmit).toBe(false);
  });

  it("needs both peak rating and questions for M2", () => {
    const lc = (q, peak) => ({ verified: true, totalQuestions: q, peakRating: peak });
    expect(evaluateMilestones(base({ leetcode: lc(300, 1599) })).predicted).toBe(1);
    expect(evaluateMilestones(base({ leetcode: lc(249, 1700) })).predicted).toBe(1);
    expect(evaluateMilestones(base({ leetcode: lc(250, 1600) })).predicted).toBe(2);
  });

  it("does not skip levels: M2 numbers without M1 award still only allow submitting M1", () => {
    const r = evaluateMilestones(base({
      leetcode: { verified: true, totalQuestions: 300, peakRating: 1700 },
      bestEventPercent: { "2:contest": 90 },
    }));
    expect(r.nextLevel).toBe(1);
    expect(r.canSubmit).toBe(false); // no M1 contest score
  });

  it("keeps awards permanent even if numbers drop", () => {
    const r = evaluateMilestones(base({ leetcode: { verified: true, totalQuestions: 10 }, awardedLevels: [1] }));
    expect(r.actual).toBe(1);
    expect(r.predicted).toBe(1);
    expect(r.nextLevel).toBe(2);
  });

  it("needs the full LeetCode 150 sheet for M3", () => {
    const lc = { verified: true, totalQuestions: 450, peakRating: 1800 };
    const sheet = (done) => ({ [LEETCODE_150_SLUG]: { done, total: 150 } });
    expect(evaluateMilestones(base({ leetcode: lc, awardedLevels: [1, 2], sheets: sheet(149) })).predicted).toBe(2);
    expect(evaluateMilestones(base({ leetcode: lc, awardedLevels: [1, 2], sheets: sheet(150) })).predicted).toBe(3);
  });

  it("marks a missing sheet as unavailable rather than met", () => {
    const r = evaluateMilestones(base({ leetcode: { verified: true, totalQuestions: 450, peakRating: 1800 }, awardedLevels: [1, 2] }));
    const sheetCriterion = r.levels[2].criteria.find((c) => c.type === "sheet_complete");
    expect(sheetCriterion).toMatchObject({ met: false, unavailable: true });
  });

  it("needs Knight and the mock for M4, and Guardian counts as Knight", () => {
    const at = (peakBadge, mock, verified = true) =>
      evaluateMilestones(base({ leetcode: { verified, peakBadge }, awardedLevels: [1, 2, 3], bestEventPercent: { "4:mock": mock } })).canSubmit;
    expect([at(0, 90), at(1, 69), at(1, 70), at(2, 70), at(2, 70, false)]).toEqual([false, false, true, true, false]);
  });

  it("needs Guardian for M5, and leaves the peer mocks to the admin", () => {
    const at = (peakBadge, awardedLevels = [1, 2, 3, 4]) => evaluateMilestones(base({ leetcode: { verified: true, peakBadge }, awardedLevels }));
    expect(at(1)).toMatchObject({ nextLevel: 5, canSubmit: false });
    expect(at(1).levels[4].criteria).toMatchObject([
      { type: "contest_badge", current: "Knight", target: "Guardian", met: false },
      { type: "admin_check", met: false },
    ]);
    expect(at(2).canSubmit).toBe(true);
    expect(at(2, [1, 2, 3, 4, 5]).levels[4].criteria.map((c) => c.met)).toEqual([true, true]);
  });

  it("reports nothing left after M5", () => {
    const r = evaluateMilestones(base({ awardedLevels: [1, 2, 3, 4, 5] }));
    expect(r).toMatchObject({ actual: 5, nextLevel: null, canSubmit: false });
  });
});

describe("levels without LeetCode criteria", () => {
  it("are not predicted until the previous level is awarded", () => {
    const levels = [DEFAULT_MILESTONE_LEVELS[0], { level: 2, name: "Milestone 2", criteria: [] }];
    const lc = { verified: true, totalQuestions: 900 };
    expect(evaluateMilestones(base({ levels, leetcode: lc })).predicted).toBe(1);
    expect(evaluateMilestones(base({ levels, leetcode: lc, awardedLevels: [1] })).predicted).toBe(2);
  });
});

describe("describeEvents", () => {
  const contest = (over) => ({ level: 1, kind: "contest", title: "M1 contest 1", resultsFinal: true, score: null, ...over });
  const mock = (over) => ({ level: 2, kind: "mock", title: "M2 mock", resultsFinal: false, score: null, ...over });
  const levels = ({ met = false, awarded = false } = {}) => [
    { level: 1, awarded, criteria: [{ type: "event_score", eventKind: "contest", met }] },
    { level: 2, awarded: false, criteria: [] },
  ];
  const mockOf = (events, state) => describeEvents(events, levels(state)).find((e) => e.level === 2);

  it("opens the M2 mock to anyone who passed an M1 contest or holds M1", () => {
    expect(mockOf([contest({ score: 90 }), mock()], { met: true }).status).toBe("pending");
    expect(mockOf([contest({ score: 90 }), mock({ resultsFinal: true })], { met: true }).status).toBe("missing");
    expect(mockOf([contest({ score: 10 }), mock()], { awarded: true }).status).toBe("pending");
  });

  it("doesn't rule anyone out while a contest that could change it is still open", () => {
    const open = contest({ title: "M1 contest 2", resultsFinal: false });
    expect(mockOf([contest({ score: 40 }), open, mock()])).toMatchObject({ status: "not_eligible_yet", waitingFor: "M1 contest 2" });
    expect(mockOf([mock()])).toMatchObject({ status: "not_eligible_yet", waitingFor: null });
    expect(mockOf([contest({ score: 40 }), { ...open, resultsFinal: true }, mock()]).status).toBe("not_eligible");
    // Their contest 2 score is in, so nothing is left to wait for.
    expect(mockOf([contest({ score: 40 }), { ...open, score: 50 }, mock()]).status).toBe("not_eligible");
  });

  it("always shows a recorded score", () => {
    expect(mockOf([contest({ score: 40 }), mock({ score: 87 })])).toMatchObject({ status: "scored", score: 87 });
  });
});

describe("scoreSections", () => {
  const event = (level, kind, score, maxScore = 100) => ({ level, kind, score, maxScore });

  it("counts what was held per milestone, averages only real scores and keeps OA mocks apart", () => {
    const events = [event(null, "oa", 30, 50), event(null, "oa", null), event(1, "contest", 0), event(1, "contest", 5, 5), event(1, "contest", null), { ...event(3, "contest", 100), attendance: "home" }, event(3, "contest", 80), event(3, "mock", null)];
    const { milestones, oa } = scoreSections(events, evaluateMilestones(base()).levels);
    expect(milestones.map((m) => m.kinds)).toEqual([
      [{ kind: "contest", passMark: 70, held: 3, taken: 2, average: 50, highest: 100 }],
      [{ kind: "mock", passMark: 85, held: 0, taken: 0, average: null, highest: null }],
      [
        { kind: "contest", passMark: 70, held: 2, taken: 1, average: 80, highest: 80 },
        { kind: "mock", passMark: 70, held: 1, taken: 0, average: null, highest: null },
      ],
      [{ kind: "mock", passMark: 70, held: 0, taken: 0, average: null, highest: null }],
      [], // M5 asks for no score
    ]);
    expect(oa).toMatchObject({ held: 2, taken: 1, average: 60 });
    expect(oa.events).toHaveLength(2);
  });
});
