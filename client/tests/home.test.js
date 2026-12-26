import { describe, expect, it } from "vitest";
import { contestLine, contestName, contestTitle, countdownTo, dayOf, daysLeft, heldAtFrom, startOf } from "../src/lib/contests.js";
import { headline, nearestFirst, taskBar } from "../src/lib/home.js";
import { isLit, navItems } from "../src/pages/Workspace/navItems.js";

const next = { level: 1, name: "Milestone 1" };
const questions = (current, target) => ({ type: "questions_total", current, target, met: current >= target });
const contest = (marksLeft) => ({ type: "event_score", current: 57, target: 70, met: false, marksLeft });
const say = (tasks, extra, unverified = false) => headline({ progress: { next, tasks }, ...extra }, unverified);

describe("the headline on Home", () => {
  it("names the gap when one thing is left, and counts the steps otherwise", () => {
    expect(say([questions(182, 150), contest(13)])).toBe("13 marks away from Milestone 1");
    expect(say([questions(182, 150), contest(1)])).toBe("1 mark away from Milestone 1");
    expect(say([questions(231, 250)])).toBe("19 questions away from Milestone 1");
    expect(say([questions(10, 150), contest(13)])).toBe("2 steps left to Milestone 1");
    expect(say([contest(undefined)])).toBe("1 step left to Milestone 1");
  });

  it("puts verifying first, and covers every other state", () => {
    expect(say([contest(13)], {}, true)).toBe("Verify LeetCode to get started");
    expect(say([questions(150, 150)], { canSubmit: true })).toBe("You're ready for Milestone 1");
    expect(say([questions(150, 150)], { waitingForReview: true })).toBe("Milestone 1 is waiting for review");
    expect(say([])).toBe("Next: Milestone 1");
    expect(headline({ progress: { next: null, tasks: [] } }, false)).toBe("You've passed every milestone");
  });

  it("fills a contest's bar out of 100, with the pass mark on it", () => {
    expect(taskBar(contest(13))).toEqual({ filled: 57, mark: 70 });
    expect(taskBar(questions(125, 250))).toEqual({ filled: 50, mark: null });
    expect(taskBar({ type: "contest_badge", current: null, target: "Knight" })).toBeNull();
  });
});

describe("contest dates", () => {
  const timed = { heldAt: "2027-01-16T04:30:00.000Z", hasStartTime: true, passMark: 70 };
  const dayOnly = { heldAt: "2027-01-16T00:00:00.000Z", hasStartTime: false, passMark: 70 };

  it("go to the server and back unchanged, in India time", () => {
    expect(new Date(heldAtFrom("2027-01-16", "10:00")).toISOString()).toBe(timed.heldAt);
    expect([dayOf(timed), startOf(timed)]).toEqual(["2027-01-16", "10:00"]);
    // Early enough to be the day before in UTC.
    const early = { heldAt: new Date(heldAtFrom("2027-01-16", "04:00")).toISOString(), hasStartTime: true };
    expect([dayOf(early), startOf(early)]).toEqual(["2027-01-16", "04:00"]);
    expect([heldAtFrom("2027-01-16", ""), dayOf(dayOnly), startOf(dayOnly)]).toEqual(["2027-01-16", "2027-01-16", ""]);
    expect([heldAtFrom("", "10:00"), dayOf({ heldAt: null })]).toEqual(["", ""]);
  });

  it("read as a day, with the time only when it is known", () => {
    expect(contestLine(timed)).toMatch(/^Saturday, 10:00 am · Pass mark 70%$/i);
    expect(contestLine(dayOnly)).toBe("Saturday · Pass mark 70%");
    expect(contestLine({ heldAt: null, passMark: 85 })).toBe("Date to be announced · Pass mark 85%");
    expect(countdownTo(dayOnly).toISOString()).toBe("2027-01-15T18:30:00.000Z");
    expect(["2027-01-16T23:00:00+05:30", "2027-01-15T01:00:00+05:30", "2026-12-26T12:00:00+05:30"].map((now) => daysLeft(timed.heldAt, new Date(now))))
      .toEqual(["Today", "Tomorrow", "21 days left"]);
  });

  it("are listed nearest first, with undated ones last", () => {
    const undated = { heldAt: null };
    expect(nearestFirst([undated, dayOnly, { ...timed, heldAt: "2027-01-05T00:00:00+05:30" }]).map((e) => e.heldAt)).toEqual(["2027-01-05T00:00:00+05:30", dayOnly.heldAt, null]);
  });

  it("use the contest's short name", () => {
    expect(contestName({ label: "Newton M2 AI mock", level: 2, kind: "mock" })).toBe("M2 AI mock");
    expect(contestName({ label: "Newton contest or faculty mock", level: 4, kind: "mock" })).toBe("M4 mock");
    expect(contestTitle("M1 contest", "2027-01-11")).toBe("M1 contest, 11 Jan");
  });
});

it("keeps one menu entry lit on every page that belongs to it", () => {
  const lit = (path) => navItems("asha").filter((item) => isLit(item, path)).map((item) => item.label);
  expect(["/workspace", "/workspace/company-kit/google", "/workspace/assignments", "/workspace/scores/abc", "/workspace/community", "/workspace/profile/asha"].map(lit))
    .toEqual([["Home"], ["Practice"], ["Practice"], ["Progress"], ["Leaderboard"], ["Profile"]]);
  expect(lit("/workspace/profile/someone-else")).toEqual([]);
});
