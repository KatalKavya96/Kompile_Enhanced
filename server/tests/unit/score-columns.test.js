import { describe, expect, it } from "vitest";
import { parseSheetLink } from "../../src/services/googleSheet.service.js";
import { readScoreColumns } from "../../src/services/scoreColumns.js";

const contest = (title, extra) => ({ title, level: 1, kind: "contest", maxScore: 100, ...extra });
const oa = (title, maxScore = 60) => ({ title, level: null, kind: "oa", maxScore });
const A = "9999010001";
const B = "9999010002";
// One student's attendance and mark in an OA, as the site would read them.
const read = (place, mark) => {
  const [{ rows, problems }] = readScoreColumns([["Enrollment No", "OA1 Attendance", "OA1 Score (/60)"], [A, place, mark]], [oa("Mock OA 1")]);
  return rows[0] ? [rows[0].score, rows[0].attendance] : (problems[0]?.problem ?? null);
};

describe("reading the marks sheet", () => {
  it("matches each column to its contest, mock or OA", () => {
    const events = [contest("M1 contest 1"), contest("M1 contest 2"), { title: "M2 AI mock", level: 2, kind: "mock", maxScore: 100 }, oa("Mock OA 1"), oa("Mock OA 3", 80)];
    const columns = readScoreColumns(
      [["Enrollment No", "Name", "M1 C1 Score (/100)", "M1 C2 Score (/100)", "M2 AI Mock Score (Rating)", "OA1 Score (/60)", "OA3 Score (/60)", "OA4 Score", "Total Score"], [A, "Asha", "1", "2", "3", "4", "5", "6", "7"]],
      events,
    );
    expect(columns.map((c) => c.event?.title ?? null)).toEqual(["M1 contest 1", "M1 contest 2", "M2 AI mock", "Mock OA 1", null, null, null]);
    expect(columns.slice(0, 4).map((c) => c.rows[0].score)).toEqual([1, 2, 3, 4]);
    expect(columns[2].rows[0].attendance).toBe("present"); // the mock is never taken at home
    expect(columns[4].reason).toMatch(/out of 60.*out of 80/);
    expect(columns[5].reason).toMatch(/Create it/);
    expect(columns[6].reason).toMatch(/doesn't know/);
  });

  it("never picks between two contests that both match", () => {
    const [column] = readScoreColumns([["Enrollment No", "M1 C1 Score"], [A, "5"]], [contest("M1 contest 1"), contest("M1 retest 1")]);
    expect(column).toEqual({ label: "M1 C1", reason: expect.stringMatching(/More than one/) });
  });

  it("follows the pod's attendance rules", () => {
    expect(read("Present", "40")).toEqual([40, "present"]);
    expect(read("Present", "0")).toEqual([0, "present"]);
    expect(read("Home", "0")).toEqual([0, "home"]);
    expect(read("Absent", "0")).toEqual([0, "absent"]);
    expect(read("Absent", "")).toEqual([0, "absent"]);
    expect(read("Absent", "20")).toEqual([20, "home"]);
    expect(read("Not on sheet", "20")).toEqual([20, "na"]);
    expect(read("Not marked", "0")).toBeNull();
    expect(read("", "")).toBeNull();
  });

  it("reports what it can't read instead of guessing", () => {
    expect(read("Present", "")).toMatch(/no mark/);
    expect(read("Present", "61")).toMatch(/more than 60/);
    expect(read("Present", "-1")).toMatch(/isn't a mark/);
    expect(read("Present", "AB")).toMatch(/isn't a mark/);
    expect(read("Late", "20")).toMatch(/Late/);
    const [{ rows, problems }] = readScoreColumns(
      [["Enrollment No", "OA1 Score"], [A, "1"], [B, "2"], [], [A, "3"], ["", "4"]],
      [oa("Mock OA 1")],
    );
    expect(rows).toEqual([{ enrollmentNo: B, score: 2 }]);
    expect(problems.map((p) => p.line)).toEqual([2, 5, 6]);
    expect(readScoreColumns([["Name", "OA1 Score"]], [])).toBeNull();
    expect(readScoreColumns([], [])).toBeNull();
  });
});

describe("the sheet's link", () => {
  const id = "x".repeat(44);
  it("gives the sheet and the tab, and refuses other addresses", () => {
    const at = (path) => parseSheetLink(`https://docs.google.com/${path}`);
    expect(at(`spreadsheets/d/${id}/edit?gid=12#gid=12`)).toEqual({ spreadsheetId: id, gid: 12 });
    expect(at(`spreadsheets/u/1/d/${id}/edit`)).toEqual({ spreadsheetId: id, gid: null });
    expect(at(`document/d/${id}/edit`)).toBeNull();
    expect(parseSheetLink(`https://example.com/?u=https://docs.google.com/spreadsheets/d/${id}/`)).toBeNull();
    expect(parseSheetLink(undefined)).toBeNull();
  });
});
