import { describe, expect, it } from "vitest";
import { eventSummary, reportScope } from "../../src/services/batchReport.service.js";
import { stepsOf } from "../../src/services/dropOff.service.js";

const summary = (kind, ...results) =>
  eventSummary({ _id: "e", kind, title: "E", maxScore: 100 }, results.map((r) => ({ results: new Map(r ? [["e", { percent: r[0], attendance: r[1] }]] : []) })));

describe("the batch report", () => {
  it("counts what each step lost", () => {
    const steps = stepsOf({ total: 10, stages: [{ id: "1:contest", level: 1, kind: "contest", from: 10, sat: 6, passed: 2 }] });
    expect(steps.map((s) => [s.count, s.lost])).toEqual([[10, 0], [6, 4], [2, 4]]);
  });

  it("starts one milestone's steps with those who had reached it", () => {
    const steps = stepsOf({ total: 10, stages: [{ id: "2:mock", level: 2, kind: "mock", from: 4, sat: 3, passed: 1 }] });
    expect(steps.map((s) => [s.label, s.count, s.lost])).toEqual([["All students", 10, 0], ["Reached the M2 mock", 4, 0], ["Sat the M2 mock", 3, 1], ["Passed the M2 mock", 1, 2]]);
  });

  it("covers what was asked for and refuses anything else", () => {
    const batch = {
      levels: [{ level: 1, name: "Milestone 1" }, { level: 2, name: "Milestone 2" }],
      events: [{ _id: "a", level: 1, kind: "contest", title: "M1 contest 1" }, { _id: "o", level: null, kind: "oa", title: "Mock OA 1" }],
      stages: [{ id: "1:contest", level: 1 }],
    };
    const covers = (query) => {
      const { title, file, events, stages } = reportScope(query, batch);
      return [title, file, events.map((e) => e._id).join(), stages.length];
    };
    expect(covers({})).toEqual(["Whole batch", "batch", "a,o", 1]);
    expect(covers({ milestone: "1" })).toEqual(["Milestone 1", "milestone-1", "a", 1]);
    expect(covers({ milestone: "oa" })).toEqual(["Juspay mock OAs", "juspay-oas", "o", 0]);
    expect(covers({ events: "a" })).toEqual(["M1 contest 1", "m1-contest-1", "a", 0]);
    expect(covers({ events: "o,a" })).toEqual(["2 contests, mocks or OAs", "2-chosen", "a,o", 0]);
    for (const query of [{ milestone: "2" }, { milestone: "x" }, { events: "" }, { events: "a,gone" }, { milestone: "1", events: "a" }]) {
      expect(() => covers(query)).toThrow();
    }
  });

  it("leaves absences and milestone marks from home out of the averages", () => {
    const marks = [[100, "present"], [40, "present"], [10, undefined], [90, "home"], [0, "absent"], null];
    expect(summary("contest", ...marks)).toMatchObject({
      took: 3, present: 2, unknown: 1, home: 1, absent: 1, none: 1, average: 50, median: 40, highest: 100, bands: [0, 1, 0, 0, 1, 0, 0, 0, 0, 1],
    });
    expect(summary("oa", ...marks)).toMatchObject({ took: 4, average: 60, median: 65 });
  });

  it("never calls a student without a result absent", () => {
    expect(summary("oa", null, null)).toMatchObject({ absent: 0, none: 2, average: null });
  });

  it("doesn't give away a mark when only one counts", () => {
    expect(summary("mock", [87, "present"], null)).toMatchObject({ took: 1, average: null, median: null, highest: null, bands: Array(10).fill(0) });
  });
});
