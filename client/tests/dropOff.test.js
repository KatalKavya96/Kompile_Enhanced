import { describe, expect, it } from "vitest";
import { dropOffLists, dropOffSteps } from "../src/lib/dropOff.js";

const stage = { id: "1:contest", level: 1, kind: "contest", passMark: 70, from: 10, sat: 6, passed: 2 };
const person = (name, stop, home = [], unknown = []) => ({ name, email: `${name}@x`, enrollmentNo: "", group: "", stop: stop && { stage: "1:contest", ...stop }, home, unknown });
const near = person("near", { step: "pass", reason: "stopped", best: 62.5, attempts: [
  { title: "C1", percent: 62.5, attendance: "present" }, { title: "C2", percent: null, attendance: "absent" }] });
const far = person("far", { step: "pass", reason: "tried", best: 0, attempts: [{ title: "C1", percent: 0, attendance: "present" }] });
const oaOnly = person("oa", null, [{ eventId: "o1", title: "OA 1", score: 40, maxScore: 50 }]);

describe("the drop-off page", () => {
  it("counts what each step lost", () => {
    expect(dropOffSteps({ total: 10, stages: [stage] }).map((s) => [s.count, s.lost])).toEqual([[10, 0], [6, 4], [2, 4]]);
  });

  it("lists the closest to passing first, with what happened each time", () => {
    const [sit, pass] = dropOffLists({ stages: [stage], students: [far, near, oaOnly] });
    expect(sit.students).toEqual([]);
    expect(pass.students).toEqual([near, far]);
    expect(pass.describe(near)).toEqual({ line: "Best is 62.5%, 7.5 short of 70%", detail: "C1: 62.5% (Class) · C2: Absent" });
    expect(pass.filters.map((f) => [f.id, f.count])).toEqual([["stopped", 1], ["tried", 1]]);
  });

  it("shows home scores even for someone who isn't stuck, such as an OA", () => {
    const home = dropOffLists({ stages: [stage], students: [near, oaOnly] }).at(-1);
    expect(home.students).toEqual([oaOnly]);
    expect(home.filters).toEqual([{ id: "o1", label: "OA 1", count: 1 }]);
    expect(home.describe(oaOnly).line).toBe("OA 1: 40/50");
    expect(home.id).toBe("home");
    const noPlace = person("unknown", null, [], [{ eventId: "o3", title: "OA 3", score: 10, maxScore: 50 }]);
    expect(dropOffLists({ stages: [], students: [noPlace] }).map((l) => [l.id, l.students.length])).toEqual([["home", 0], ["unknown", 1]]);
    expect(dropOffLists({ stages: [], students: [] })).toEqual([]);
  });
});
