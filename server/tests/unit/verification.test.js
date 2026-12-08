import { describe, expect, it } from "vitest";
import { generateVerificationCode, textContainsCode } from "../../src/utils/verification.js";
import { transformLeetcodeResponse } from "../../src/transformers/leetcode.transformer.js";

describe("verification codes", () => {
  it("are random and readable", () => {
    const codes = new Set(Array.from({ length: 200 }, generateVerificationCode));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(c).toMatch(/^KOMPILE-[A-HJ-NP-Z2-9]{8}$/);
  });

  it("match only as a whole token", () => {
    const code = "KOMPILE-ABCD2345";
    expect(textContainsCode(`hello ${code}`, code)).toBe(true);
    expect(textContainsCode(`${code}.`, code)).toBe(true);
    expect(textContainsCode(`${code}X`, code)).toBe(false);
    expect(textContainsCode(`X${code}`, code)).toBe(false);
    expect(textContainsCode(code.toLowerCase(), code)).toBe(false);
    expect(textContainsCode(null, code)).toBe(false);
  });
});

describe("LeetCode transformer", () => {
  const base = {
    user: {
      username: "u",
      profile: { ranking: 12345 },
      badges: [{ id: 7, displayName: "50 Days Badge 2026", icon: "/static/b.png", creationDate: "2026-03-01" }],
    },
    contest: { rating: 1712.4, attendedContestsCount: 3, globalRanking: 900, topPercentage: 12.5, badge: { name: "Knight" } },
    contestHistory: [
      { attended: false, rating: 1500, contest: { title: "skipped", startTime: 1 } },
      { attended: true, rating: 1650.2, ranking: 4000, problemsSolved: 2, totalProblems: 4, contest: { title: "Weekly 1", startTime: 1700000000 } },
      { attended: true, rating: 1890.7, ranking: 300, problemsSolved: 4, totalProblems: 4, contest: { title: "Weekly 2", startTime: 1700600000 } },
    ],
  };

  it("keeps attended contests only and finds the peak", () => {
    const out = transformLeetcodeResponse(base);
    expect(out.contestHistory.map((h) => h.title)).toEqual(["Weekly 1", "Weekly 2"]);
    expect(out.peakRating).toBe(1891);
    expect(out.contestBadge).toBe("Knight");
    expect(out.stats).toMatchObject({ globalRanking: 900, topPercentage: 12.5, ranking: 12345 });
  });

  it("makes badge icons absolute", () => {
    const [badge] = transformLeetcodeResponse(base).badges;
    expect(badge).toMatchObject({ id: "7", name: "50 Days Badge 2026", icon: "https://leetcode.com/static/b.png" });
  });

  it("has no peak when the student never did a contest", () => {
    const out = transformLeetcodeResponse({ user: { username: "u" }, contest: null, contestHistory: [] });
    expect(out.peakRating).toBeNull();
    expect(out.contestHistory).toEqual([]);
  });
});
