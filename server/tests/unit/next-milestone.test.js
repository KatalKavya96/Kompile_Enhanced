import { describe, expect, it } from "vitest";
import { evaluateMilestones } from "../../src/services/milestone.evaluator.js";
import { nextMilestone } from "../../src/services/nextMilestone.js";
import { DEFAULT_MILESTONE_LEVELS } from "../../src/config/milestoneDefaults.js";

const progress = ({ questions = 0, peak = null, badge = 0, verified = true, best = {}, awarded = [] }) =>
  nextMilestone(evaluateMilestones({
    levels: DEFAULT_MILESTONE_LEVELS,
    leetcode: { verified, totalQuestions: questions, peakRating: peak, peakBadge: badge },
    sheets: {},
    bestEventPercent: best,
    awardedLevels: awarded,
  }));

describe("progress to the next milestone", () => {
  it("counts finished requirements, not the ones in progress", () => {
    const at = (questions, peak, mock) => progress({ awarded: [1], questions, peak, best: { "2:mock": mock } }).percent;
    expect(at(249, 1599, 84)).toBe(0);
    expect(at(250, 1599, 84)).toBe(33);
    expect(at(250, 1600, 84)).toBe(67);
    expect(at(250, 1600, 85)).toBe(100);
  });

  it("doesn't let extra questions stand in for a missing contest", () => {
    const p = progress({ questions: 900 });
    expect(p).toMatchObject({ actual: 0, next: { level: 1 }, percent: 50 });
    expect(p.tasks.filter((t) => !t.met).map((t) => t.label)).toEqual(["Newton M1 contest"]);
  });

  it("ignores an unverified LeetCode account", () => {
    expect(progress({ questions: 900, verified: false }).percent).toBe(0);
  });

  it("keeps the peer mocks as left to do until M5 is approved, and has nothing after it", () => {
    expect(progress({ awarded: [1, 2, 3, 4], badge: 1 })).toMatchObject({ actual: 4, next: { level: 5 }, percent: 0 });
    expect(progress({ awarded: [1, 2, 3, 4], badge: 2 }).percent).toBe(50);
    expect(progress({ awarded: [1, 2, 3, 4, 5] })).toMatchObject({ actual: 5, next: null, percent: null });
  });
});
