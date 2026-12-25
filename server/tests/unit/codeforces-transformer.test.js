import { describe, expect, it } from "vitest";
import { transformCodeforcesResponse } from "../../src/transformers/codeforces.transformer.js";

describe("transformCodeforcesResponse", () => {
  const raw = { profile: { handle: "asha" }, totalQuestions: 3, totalActiveDays: 2 };

  it("stores rated contests in the same shape as LeetCode's", () => {
    const date = new Date("2026-12-01");
    const result = transformCodeforcesResponse({
      ...raw,
      contestSummary: {
        totalContests: 1, currentRating: 1250, maxRating: 1310, rankTitle: "Pupil",
        ratingPoints: [{ contestName: "Round 1", rank: 90, oldRating: 1200, newRating: 1250, date }],
      },
    });
    expect(result.contestHistory).toEqual([{ title: "Round 1", startTime: date, rating: 1250, ranking: 90 }]);
    expect(result).toMatchObject({ peakRating: 1310, contestBadge: "Pupil" });
  });

  it("handles a student with no rated contests", () => {
    expect(transformCodeforcesResponse(raw)).toMatchObject({ contestHistory: [], peakRating: null, contestBadge: null });
  });
});
