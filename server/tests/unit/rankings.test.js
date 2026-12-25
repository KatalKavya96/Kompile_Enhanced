import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/services/milestone.service.js", () => ({ getMilestoneLevels: vi.fn(async () => []) }));
const { rankRows } = await import("../../src/services/rankings.service.js");

const row = (username, over = {}) => ({ username, questions: 0, peakRating: null, rating: null, milestone: 0, ...over });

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

  it("puts students without a rating last with no rank, or leaves them out", () => {
    const rows = [row("b"), row("c", { questions: 50 }), row("a", { peakRating: 1700 })];
    expect(rankRows(rows, "peakRating").map((r) => [r.username, r.rank])).toEqual([["a", 1], ["c", null], ["b", null]]);
    expect(rankRows(rows, "peakRating", { rankedOnly: true }).map((r) => r.username)).toEqual(["a"]);
  });

  it("orders same-rating students by questions, without changing their shared rank", () => {
    const ranked = rankRows([
      row("x", { peakRating: 1800, questions: 100 }),
      row("y", { peakRating: 1800, questions: 400 }),
    ], "peakRating");
    expect(ranked.map((r) => [r.username, r.rank])).toEqual([["y", 1], ["x", 1]]);
  });

  it("orders the milestone board by level, then questions, and ranks on both", () => {
    const ranked = rankRows([
      row("none", { questions: 900 }),
      row("fewer", { milestone: 2, questions: 260 }),
      row("top", { milestone: 3, questions: 10 }),
      row("more", { milestone: 2, questions: 300 }),
      row("tied", { milestone: 2, questions: 260 }),
    ], "milestone");
    expect(ranked.map((r) => [r.username, r.rank])).toEqual([["top", 1], ["more", 2], ["fewer", 3], ["tied", 3], ["none", 5]]);
  });
});
