import { describe, expect, it } from "vitest";
import { evaluateMilestones } from "../../src/services/milestone.evaluator.js";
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

  it("lets M5 be submitted once M4 is awarded (admin decides)", () => {
    const r = evaluateMilestones(base({ awardedLevels: [1, 2, 3, 4] }));
    expect(r.nextLevel).toBe(5);
    expect(r.canSubmit).toBe(true);
  });

  it("reports nothing left after M5", () => {
    const r = evaluateMilestones(base({ awardedLevels: [1, 2, 3, 4, 5] }));
    expect(r).toMatchObject({ actual: 5, nextLevel: null, canSubmit: false });
  });
});

describe("levels without LeetCode criteria", () => {
  it("are not predicted until the previous level is awarded", () => {
    const lc = { verified: true, totalQuestions: 900, peakRating: 2500 };
    const sheets = { [LEETCODE_150_SLUG]: { done: 150, total: 150 } };
    expect(evaluateMilestones(base({ leetcode: lc, sheets, awardedLevels: [1, 2] })).predicted).toBe(3);
    expect(evaluateMilestones(base({ leetcode: lc, sheets, awardedLevels: [1, 2, 3] })).predicted).toBe(4);
  });
});
