import { describe, expect, it } from "vitest";
import { assignments, findProblem, requiredKeys } from "../../src/config/assignments.js";
import { topicOf, topicStrengths } from "../../src/config/practiceTopics.js";
import { addSubmission, dueDay, indiaDay, isDue, setRevised } from "../../src/services/revision.js";
import { pickForDay } from "../../src/services/today.service.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-26T06:00:00Z");
const daysAgo = (n) => new Date(NOW - n * DAY);
const daysLater = (n) => new Date(+NOW + n * DAY);
const all = assignments.flatMap((a) => a.problems);
const topicsAt = (counts) => ({ ...Object.fromEntries(all.map((p) => [topicOf(p), 100])), ...counts });
const solvedAll = (keys, at = NOW) => Object.fromEntries([...keys].map((key) => [key, { at, verified: false }]));
const pick = (options) => pickForDay({ solved: {}, strengths: topicsAt({ Graphs: 1, Trees: 2 }), now: NOW, ...options });
const problemOf = ({ key }) => findProblem(key);

describe("topics", () => {
  it("puts every assignment pattern in a topic LeetCode reports on", () => {
    const known = Object.keys(topicStrengths([]));
    expect(all.filter((p) => !known.includes(topicOf(p))).map((p) => p.pattern)).toEqual([]);
  });

  it("uses the largest of a topic's tags and 0 for missing ones", () => {
    expect(topicStrengths([{ topic: "Tree", count: 12 }, { topic: "Binary Tree", count: 9 }])).toMatchObject({ Trees: 12, Graphs: 0 });
  });
});

describe("revision dates", () => {
  it("comes back after 3, 7 and 21 days, then stops", () => {
    let entry = { at: NOW, verified: true };
    for (const day of [3, 7, 21]) {
      expect(isDue(entry, daysLater(day - 1))).toBe(false);
      expect(isDue(entry, daysLater(day))).toBe(true);
      entry = setRevised(entry, true, daysLater(day));
    }
    expect(dueDay(entry)).toBe(null);
  });

  it("moves later revisions back after a late one, and ignores one done early", () => {
    const entry = { at: daysAgo(10), verified: true };
    expect(dueDay(setRevised(entry, true, NOW))).toBe(indiaDay(NOW) + 4);
    const recent = { at: daysAgo(1), verified: true };
    expect(setRevised(recent, true, NOW)).toBe(recent);
  });

  it("starts a new day at midnight in India", () => {
    expect(indiaDay("2026-12-25T18:30:00Z") - indiaDay("2026-12-25T18:29:00Z")).toBe(1);
  });

  it("can take back only today's revision", () => {
    const entry = { at: daysAgo(3), verified: false };
    expect(setRevised(setRevised(entry, true, NOW), false, NOW).revisions).toEqual([]);
    const older = { at: daysAgo(9), verified: false, revisions: [daysAgo(6)] };
    expect(setRevised(older, false, NOW)).toBe(older);
  });

  it("counts a LeetCode submission once, as a revision only when one is due", () => {
    const first = addSubmission(undefined, daysAgo(3));
    expect(first).toEqual({ at: daysAgo(3), verified: true });
    expect(addSubmission(first, daysAgo(3))).toBe(first);
    const revised = addSubmission(first, NOW);
    expect(revised.revisions).toEqual([NOW]);
    expect(addSubmission(revised, NOW)).toBe(revised);
  });

  it("keeps revisions when LeetCode confirms a self-reported solve", () => {
    const entry = { at: daysAgo(5), verified: false, revisions: [daysAgo(2)] };
    expect(addSubmission(entry, daysAgo(5))).toEqual({ ...entry, verified: true });
  });
});

describe("picking three problems", () => {
  it("opens the weakest topic with a warm-up, then a Juspay one, then the next topic", () => {
    const problems = pick().map(problemOf);
    expect(problems.map(topicOf)).toEqual(["Graphs", "Graphs", "Trees"]);
    expect(problems.map((p) => p.priority === "direct")).toEqual([false, true, true]);
    expect(problems[0].difficulty).toBe("easy");
  });

  it("rests the last list's topics", () => {
    expect(pick({ previous: pick() }).map((p) => topicOf(problemOf(p)))).not.toContain("Graphs");
  });

  it("swaps one new problem for a revision, Juspay ones first", () => {
    const solved = {
      "lc-contiguous-array": { at: daysAgo(9), verified: true },
      "nst-aos61o5cl8xt": { at: daysAgo(4), verified: false },
      "nst-2bdh1d1wzgco": { at: daysAgo(1), verified: false },
    };
    const picks = pick({ solved });
    expect(picks.map((p) => p.kind)).toEqual(["new", "new", "revise"]);
    expect(picks[2].key).toBe("nst-aos61o5cl8xt");
  });

  it("offers optional problems only after the required ones, then only revisions", () => {
    const optional = pick({ solved: solvedAll(requiredKeys) }).map(({ key }) => key);
    expect(optional).toHaveLength(3);
    expect(optional.some((key) => requiredKeys.has(key))).toBe(false);
    const everything = all.map((p) => p.key);
    expect(pick({ solved: solvedAll(everything) })).toEqual([]);
    expect(pick({ solved: solvedAll(everything, daysAgo(5)) }).map((p) => p.kind)).toEqual(["revise", "revise", "revise"]);
  });

  it("works through every required problem without repeating one, with no LeetCode data", () => {
    const seen = [];
    let previous = [];
    while (seen.length < requiredKeys.size) {
      const picks = pickForDay({ solved: solvedAll(seen), strengths: null, previous, now: NOW }).filter((p) => requiredKeys.has(p.key));
      expect(picks.length).toBeGreaterThan(0);
      seen.push(...picks.map((p) => p.key));
      previous = picks;
    }
    expect(new Set(seen).size).toBe(requiredKeys.size);
  });
});
