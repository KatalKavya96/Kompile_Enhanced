import { describe, expect, it } from "vitest";
import { followBatch } from "../../src/services/dropOff.service.js";

const levels = [
  { level: 1, criteria: [{ type: "questions_total", min: 150 }, { type: "event_score", eventKind: "contest", minPercent: 70 }] },
  { level: 2, criteria: [{ type: "event_score", eventKind: "mock", minPercent: 85 }] },
  { level: 3, criteria: [{ type: "event_score", eventKind: "contest", minPercent: 70 }] },
];
const event = (_id, level, kind) => ({ _id, level, kind, title: _id, heldAt: null, resultsFinal: true });
const events = [event("c1", 1, "contest"), event("c2", 1, "contest"), event("mock", 2, "mock")];

// c1, c2 and mock: a number is a score in person, "h80" one from home, "a" absent.
const student = (key, marks, awarded = []) => ({
  key,
  awarded: new Set(awarded),
  results: new Map(events.flatMap(({ _id }, i) => {
    const mark = marks[i];
    if (mark == null) return [];
    if (mark === "a") return [[_id, { percent: 0, attendance: "absent" }]];
    if (typeof mark === "string") return [[_id, { percent: Number(mark.slice(1)), attendance: "home" }]];
    return [[_id, { percent: mark, attendance: "present" }]];
  })),
});
const follow = (...students) => followBatch({ levels, events, students });
const stopOf = (marks, awarded) => {
  const { stage, step, reason, best } = follow(student("x", marks, awarded)).stops.get("x") ?? {};
  return stage && [stage, step, reason, best];
};

describe("following the batch", () => {
  it("says where each student stopped and why", () => {
    expect(stopOf(["a", "a"])).toEqual(["1:contest", "sit", "absent", null]);
    expect(stopOf([])).toEqual(["1:contest", "sit", "none", null]);
    expect(stopOf(["h90", "a"])).toEqual(["1:contest", "sit", "home", 90]);
    expect(stopOf([62, "a"])).toEqual(["1:contest", "pass", "stopped", 62]);
    expect(stopOf([62, "h95"])).toEqual(["1:contest", "pass", "stopped", 62]);
    expect(stopOf([62, 50])).toEqual(["1:contest", "pass", "tried", 62]);
    expect(stopOf([0, 0])).toEqual(["1:contest", "pass", "tried", 0]);
    expect(stopOf([69.99, "a"])).toEqual(["1:contest", "pass", "stopped", 69.99]);
    expect(stopOf([70, "a"])).toEqual(["2:mock", "sit", "none", null]);
    expect(stopOf([70, "a", 84])).toEqual(["2:mock", "pass", "tried", 84]);
    expect(stopOf([70, "a", 85])).toBeUndefined();
  });

  it("counts a score whose place isn't known, under NA", () => {
    const unknown = { key: "x", awarded: new Set(), results: new Map([["c1", { percent: 60, attendance: undefined }]]) };
    const { stages, stops } = follow(unknown);
    expect(stages[0]).toMatchObject({ sat: 1, passed: 0, events: [{ unknown: 1, present: 0 }, { none: 1 }] });
    expect(stops.get("x")).toMatchObject({ step: "pass", best: 60 });
  });

  it("counts an awarded milestone as passed", () => {
    expect(stopOf(["a", "a"], [1])).toEqual(["2:mock", "sit", "none", null]);
    expect(follow(student("x", ["a", "a"], [1])).stages[0]).toMatchObject({ sat: 1, passed: 1 });
  });

  it("only counts students who still needed a contest, and only those who passed the step before", () => {
    const { total, stages } = follow(
      student("first", [80, "a", 90]), student("second", [40, 75]), student("gone", [40, "a"]),
      student("home", ["h99", "h99"]), student("jumped", ["a", "a", 95]),
    );
    expect(total).toBe(5);
    expect(stages.map((s) => s.id)).toEqual(["1:contest", "2:mock"]); // nothing held for M3
    expect(stages[0]).toMatchObject({ from: 5, sat: 3, passed: 2, outside: 0 });
    expect(stages[0].events).toMatchObject([
      { expected: 5, present: 3, home: 1, absent: 1, none: 0, passed: 1 },
      { expected: 4, present: 1, home: 1, absent: 2, none: 0, passed: 1 },
    ]);
    expect(stages[1]).toMatchObject({ from: 2, sat: 1, passed: 1, outside: 1 });
    expect(stages[1].events).toMatchObject([{ expected: 2, present: 1, none: 1, passed: 1 }]);
  });
});
