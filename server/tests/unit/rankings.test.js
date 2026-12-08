import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/services/milestone.service.js", () => ({ getMilestoneLevels: vi.fn(async () => []) }));
const { rankRows } = await import("../../src/services/rankings.service.js");

const row = (username, over = {}) => ({ username, questions: 0, peakRating: null, rating: null, milestone: 0, milestoneAt: null, ...over });

describe("rankRows", () => {
  it("gives tied students the same rank and skips the next ranks", () => {
    const ranked = rankRows([
      row("c", { questions: 300 }),
      row("a", { questions: 500 }),
      row("b", { questions: 300 }),
      row("d", { questions: 100 }),
    ], "questions");
    expect(ranked.map((r) => [r.username, r.rank])).toEqual([["a", 1], ["b", 2], ["c", 2], ["d", 4]]);
  });

  it("leaves students without a rating off the rating boards", () => {
    const ranked = rankRows([row("a", { peakRating: 1700 }), row("b")], "peakRating");
    expect(ranked.map((r) => r.username)).toEqual(["a"]);
  });

  it("orders same-rating students by questions, without changing their shared rank", () => {
    const ranked = rankRows([
      row("x", { peakRating: 1800, questions: 100 }),
      row("y", { peakRating: 1800, questions: 400 }),
    ], "peakRating");
    expect(ranked.map((r) => [r.username, r.rank])).toEqual([["y", 1], ["x", 1]]);
  });

  it("orders the milestone board by level, then who got there first", () => {
    const ranked = rankRows([
      row("late", { milestone: 2, milestoneAt: 2000 }),
      row("early", { milestone: 2, milestoneAt: 1000 }),
      row("top", { milestone: 3, milestoneAt: 5000 }),
      row("none", { milestone: 0 }),
    ], "milestone");
    expect(ranked.map((r) => r.username)).toEqual(["top", "early", "late", "none"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });
});
