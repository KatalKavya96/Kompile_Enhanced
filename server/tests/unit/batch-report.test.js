import { describe, expect, it } from "vitest";
import { eventSummary } from "../../src/services/batchReport.service.js";
import { stepsOf } from "../../src/services/dropOff.service.js";

const summary = (kind, ...results) =>
  eventSummary({ _id: "e", kind, title: "E", maxScore: 100 }, results.map((r) => ({ results: new Map(r ? [["e", { percent: r[0], attendance: r[1] }]] : []) })));

describe("the batch report", () => {
  it("counts what each step lost", () => {
    const steps = stepsOf({ total: 10, stages: [{ id: "1:contest", level: 1, kind: "contest", from: 10, sat: 6, passed: 2 }] });
    expect(steps.map((s) => [s.count, s.lost])).toEqual([[10, 0], [6, 4], [2, 4]]);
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
