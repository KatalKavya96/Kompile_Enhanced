import writeExcelFile from "write-excel-file/node";
import { batchLabel } from "./studentProgress.service.js";
import { stageName } from "./dropOff.service.js";
import { PLACES, longDay, reportNotes } from "./reportText.js";

const HEADER = { fontWeight: "bold", backgroundColor: "#0673f9", textColor: "#ffffff", wrap: true, alignVertical: "center", height: 34 };
const header = (value) => ({ ...HEADER, value });
const centred = (value) => ({ ...HEADER, value, align: "center" });
const numbers = (value) => ({ ...HEADER, value, align: "right" });
const heading = (value) => [{ value, fontWeight: "bold", fontSize: 13, height: 26, alignVertical: "center" }];
const share = (count, total) => (total ? { value: count / total, format: "0%", fontSize: 11 } : null);
const middle = (value) => (value === null ? null : { value, align: "center", fontSize: 11 });
const percent = (n) => (n === null ? null : { value: n / 100, format: "0.0%", align: "center", fontSize: 11 });
// Text stays text: a name that starts with "=" is never run as a formula.
const text = (value) => (value ? { value: String(value), type: String } : null);

function summarySheet(report) {
  const data = [
    [{ value: `LCC DSA report: ${report.covers.title}`, fontWeight: "bold", fontSize: 16, height: 30 }],
    [`Made on ${longDay(report.generatedAt)}`],
    ...(report.covers.detail ? [[`Covers ${report.covers.detail}`]] : []),
    [],
    [header("The batch"), numbers("Students"), numbers("Of everyone")],
    ...[["On the student list or with a score", report.total], ["Joined the site", report.joined], ["LeetCode verified", report.verified],
      ...report.awards.filter((a) => a.count).map((a) => [`Awarded ${a.name}`, a.count])]
      .map(([label, count]) => [label, count, share(count, report.total)]),
    [],
    ...(report.stages.length ? [
      [header("Step"), numbers("Students"), numbers("Of everyone"), centred("Lost since the step before")],
      ...report.steps.map((s) => [s.label, s.count, share(s.count, report.total), middle(s.lost)]),
      [],
      [header("Where students stopped"), numbers("Students"), numbers("Of everyone"), centred("Why")],
      ...report.stops.map((s) => [s.label, s.count, share(s.count, report.total), { value: s.reasons.map((r) => `${r.label}: ${r.count}`).join(", "), align: "center" }]),
      [],
    ] : []),
    heading("How to read this"),
    ...reportNotes(report).map((note) => [note]),
  ];
  return { sheet: "Summary", data, columns: [{ width: 40 }, { width: 12 }, { width: 14 }, { width: 50 }], showGridLines: false };
}

function studentSheet(report, students) {
  const columns = [
    ["Name", 26, (s) => text(s.name), header],
    ["Email", 38, (s) => text(s.email), header],
    ["Enrollment no", 15, (s) => text(s.enrollmentNo), header],
    ["Group", 11, (s) => text(s.group), header],
    ["Batch", 10, (s) => text(batchLabel(s.graduationYear)), header],
    ...(report.stages.length ? [
      ["Where they are now", 30, (s) => text(s.stop), header],
      ["Why", 24, (s) => text(s.reason), header],
    ] : []),
    ...report.stages.map((stage, i) => [`Best ${stageName(stage)}`, 12, (s) => percent(s.best[i])]),
    ...report.events.flatMap((e, i) => [
      [`${e.title} (out of ${e.maxScore})`, 16, (s) => middle(s.results[i].score)],
      [`${e.title}: where`, 14, (s) => middle(PLACES[s.results[i].attendance] ?? "No result")],
    ]),
    ["Joined the site", 10, (s) => middle(s.joined ? "Yes" : "No")],
    ["LeetCode", 20, (s) => text(s.leetcode), header],
    ["LeetCode verified", 11, (s) => middle(s.verified ? "Yes" : "No")],
    ["Questions", 11, (s) => middle(s.questions)],
    ["Peak rating", 11, (s) => middle(s.peakRating)],
    ["Assignments solved", 12, (s) => middle(s.assignments)],
    ["Milestone awarded", 12, (s) => middle(s.milestone ? `M${s.milestone}` : null)],
  ];
  return {
    sheet: "Students",
    data: [columns.map(([title, , , side = centred]) => side(title)), ...students.map((s) => columns.map(([, , read]) => read(s)))],
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
    stickyColumnsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: students.length + 1, column: columns.length } },
  };
}

function eventSheet({ events }) {
  const columns = [
    ["Contest, mock or OA", 32, (e) => text(e.title), header],
    ["Date", 16, (e) => longDay(e.heldAt), header],
    ["Out of", 9, (e) => middle(e.maxScore)],
    ["Counted", 10, (e) => middle(e.took)],
    ...Object.entries(PLACES).map(([place, label]) => [label, 9, (e) => middle(e[place])]),
    ["No result", 10, (e) => middle(e.none)],
    ["New passes", 10, (e) => middle(e.firstPasses)],
    ["Average", 10, (e) => percent(e.average)],
    ["Median", 10, (e) => percent(e.median)],
    ["Highest", 10, (e) => percent(e.highest)],
    ...Array.from({ length: 10 }, (_, i) => [i === 9 ? "90-100%" : `${i * 10}-${i * 10 + 9}%`, 9, (e) => middle(e.bands[i])]),
  ];
  return {
    sheet: "Contests and OAs",
    data: [columns.map(([title, , , side = centred]) => side(title)), ...events.map((e) => columns.map(([, , read]) => read(e)))],
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
    stickyColumnsCount: 1,
  };
}

// Resolves to an Excel file as a Buffer, with every student's marks.
export const reportSheet = ({ report, students }) =>
  writeExcelFile([summarySheet(report), studentSheet(report, students), eventSheet(report)], { fontFamily: "Calibri", fontSize: 11 }).toBuffer();
