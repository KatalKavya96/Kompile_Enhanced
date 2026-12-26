import { describe, expect, it } from "vitest";
import { nextContest, withMarksLeft } from "../../src/services/nextContest.js";

const now = new Date("2027-01-10T12:00:00+05:30");
const event = (heldAt, extra) => ({ level: 3, kind: "contest", heldAt: heldAt && new Date(heldAt), maxScore: 100, ...extra });
const task = (eventKind, extra) => ({ type: "event_score", eventKind, label: `Newton M3 ${eventKind}`, target: 70, current: null, met: false, ...extra });
const progress = (...tasks) => ({ next: { level: 3 }, tasks: [{ type: "questions_total", met: false }, ...tasks] });
const level = (n, ...criteria) => ({ level: n, awarded: false, criteria: [{ type: "questions_total", met: false }, ...criteria] });
const dayFor = (levels, events, at = now) => nextContest(levels, events, at)?.heldAt?.toISOString().slice(0, 10);

describe("the next contest on a student's home page", () => {
  it("is the nearest one that their next milestone still needs", () => {
    const events = [event("2027-01-20"), event("2027-01-12", { kind: "mock" }), event("2027-01-15"), event("2027-01-11", { level: 1 }), event("2027-01-09")];
    const passed = { ...level(1, task("contest")), awarded: true };
    expect(dayFor([passed, level(3, task("contest"), task("mock"))], events)).toBe("2027-01-12");
    expect(dayFor([passed, level(3, task("contest"), task("mock", { met: true }))], events)).toBe("2027-01-15");
  });

  it("moves on to the next milestone's once passed, whatever else is missing", () => {
    // Several milestones can share a day.
    const events = [1, 2, 3].map((n) => event("2027-01-11", { level: n }));
    const levels = [level(1, task("contest", { met: true })), level(2, task("contest")), level(3, task("contest"))];
    expect(nextContest(levels, events, now)).toMatchObject({ level: 2, kind: "contest", hasStartTime: false });
  });

  it("stays through its own day in India, and is gone the next", () => {
    const events = [event("2027-01-10T10:00:00+05:30", { hasStartTime: true })];
    const levels = [level(3, task("contest"))];
    expect(nextContest(levels, events, new Date("2027-01-10T23:59:00+05:30"))).toMatchObject({ heldAt: events[0].heldAt, hasStartTime: true });
    expect(nextContest(levels, events, new Date("2027-01-11T00:00:00+05:30"))).toMatchObject({ heldAt: null, passMark: 70 });
  });

  it("is nothing when no contest is left to pass", () => {
    expect(nextContest([level(3, task("contest", { met: true })), level(5)], [event("2027-01-20")], now)).toBeNull();
    expect(nextContest([], [], now)).toBeNull();
  });
});

describe("marks still needed", () => {
  const left = (extra, events) => withMarksLeft(progress(task("contest", extra)), events).tasks[1].marksLeft;
  it("counts whole marks, only when every attempt has the same maximum", () => {
    expect(left({ current: 57 }, [event(null)])).toBe(13);
    expect(left({ current: 50 }, [event(null, { maxScore: 10 })])).toBe(2);
    expect(left({ current: 57 }, [event(null), event(null, { maxScore: 60 })])).toBeUndefined();
    expect(left({ current: null }, [event(null)])).toBeUndefined();
  });
});
