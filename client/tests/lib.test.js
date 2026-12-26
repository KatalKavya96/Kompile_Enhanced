// The rules the site itself decides: what an uploaded score file means, which
// batch a year is, and when timed things appear.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { batchLabel, batchOptions, graduationYearFromBatch, studyYear } from "../src/lib/batch.js";
import { countProblems, inSection, nextProblem, tally } from "../src/lib/assignments.js";
import { hasEnrollment, parseCsv, toRosterRows, toScoreRows } from "../src/lib/csv.js";
import { indiaDay, indiaIso, indiaTime } from "../src/lib/indiaTime.js";
import { driveIsOver, markOpenedToday, openedToday } from "../src/lib/juspay.js";
import { climb } from "../src/lib/leaderboard.js";
import { SHOW_AFTER_MS, isBarDue, markFollowed, markShown } from "../src/lib/linkedin.js";
import { formatTask } from "../src/lib/nextMilestone.js";
import { changeSince, heldLine, latestScored, marksShort, percentOf, scoreGroups, statusLabel } from "../src/lib/scores.js";
import { endsChecking, isVerified, needsVerification, nextCheckIn } from "../src/lib/verification.js";

const DAY = 24 * 60 * 60 * 1000;

describe("uploaded files", () => {
  it("reads what Excel saves: a hidden first character, Windows line ends, quotes and blank lines", () => {
    const { headers, rows } = parseCsv('\uFEFFName, Email ,Score\r\n"Rao, ""AJ"" Arjun",a@x.in, 90 \r\n\r\n"two\nlines",b@x.in,70');
    expect(headers).toEqual(["name", "email", "score"]);
    expect(rows).toEqual([
      { name: 'Rao, "AJ" Arjun', email: "a@x.in", score: "90" },
      { name: "two\nlines", email: "b@x.in", score: "70" },
    ]);
    expect(parseCsv("")).toEqual({ headers: [], rows: [] });
  });

  it("matches a score by email, username or enrollment number, and reports the rows it can't use", () => {
    const { headers, rows } = parseCsv("Enrollment No,Email,Marks\n240101,,55\n,a@x.in,0\n,b@x.in,absent\n,,80");
    expect(hasEnrollment(headers)).toBe(true);
    const { ok, bad } = toScoreRows(rows);
    expect(ok).toEqual([{ enrollmentNo: "240101", score: 55 }, { email: "a@x.in", score: 0 }]);
    expect(bad.map((b) => b.rowNumber)).toEqual([3, 4]);
    expect(toScoreRows([{ username: "asha", score: "12.5" }]).ok).toEqual([{ username: "asha", score: 12.5 }]);
  });

  it("never turns an empty mark into a zero", () => {
    for (const header of ["Score", "Marks"]) {
      const { ok, bad } = toScoreRows(parseCsv(`Email,${header}\na@x.in,\nb@x.in,40`).rows);
      expect([header, ok, bad.length]).toEqual([header, [{ email: "b@x.in", score: 40 }], 1]);
    }
  });

  it("passes attendance on, and lists absent students without a mark", () => {
    const { ok, bad } = toScoreRows(parseCsv("Email,Score,Attendance\na@x.in,80,Home\nb@x.in,,Absent\nc@x.in,,Present\nd@x.in,9,Absent\ne@x.in,7,").rows);
    expect(ok).toEqual([
      { email: "a@x.in", score: 80, attendance: "Home" },
      { email: "b@x.in", score: 0, attendance: "Absent" },
      { email: "d@x.in", score: 9, attendance: "Absent" }, // the server refuses it
      { email: "e@x.in", score: 7 },
    ]);
    expect(bad.map((b) => b.rowNumber)).toEqual([3]);
  });

  it("reads the student list with the column names colleges use", () => {
    const { rows } = parseCsv("College Email,Full Name,Batch,Section\na@x.in,Asha,2024-28,A\n,No Email,2024,B\nc@x.in,Chen,Group C,");
    expect(toRosterRows(rows)).toEqual({
      ok: [
        { email: "a@x.in", enrollmentNo: undefined, name: "Asha", group: "A", graduationYear: 2028 },
        { email: "c@x.in", enrollmentNo: undefined, name: "Chen", group: "Group C", graduationYear: undefined },
      ],
      skipped: 1,
    });
  });
});

describe("batches", () => {
  it.each([["2024-28", 2028], ["2024–2028", 2028], ["2024", 2028], ["Group A", undefined], ["", undefined], [null, undefined]])(
    "reads %o as graduating in %o", (text, year) => expect(graduationYearFromBatch(text)).toBe(year),
  );

  it("moves everyone up a year in July", () => {
    expect(batchLabel(2028)).toBe("2024–28");
    expect([5, 6].map((month) => studyYear(2028, new Date(2026, month, 15)))).toEqual(["2nd year", "3rd year"]);
    expect(studyYear(2025, new Date(2026, 0, 1))).toBe("Alumni");
    expect(batchOptions(2024, new Date(2026, 11, 25)).map((o) => o.value)).toEqual([2030, 2029, 2028, 2027, 2024]);
  });
});

it("shows contest times as India's clock does, whatever the computer is set to", () => {
  const lateEvening = "2026-12-26T20:00:00Z";
  expect(indiaDay(lateEvening)).toBe("2026-12-27");
  expect(indiaTime(lateEvening)).toMatch(/^1:30\sam$/i);
  expect(indiaIso(lateEvening)).toBe("2026-12-27T01:30:00+05:30");
});

it("describes where a student stands on each requirement", () => {
  expect([
    { type: "questions", current: 90, target: 150 },
    { type: "peak_rating", current: null, target: 1600 },
    { type: "event_score", current: null, target: 70 },
    { type: "event_score", current: 0, target: 70 },
    { type: "contest_badge", current: "Knight", met: false },
    { type: "contest_badge", current: null },
    { type: "admin_check", met: true },
    { type: "event_score", unavailable: true },
  ].map(formatTask)).toEqual([
    "90 / 150", "- / 1600", "No score yet", "0%, needs 70%", "Knight so far", "Not earned yet", "Confirmed", "Not set up yet",
  ]);
});

it("counts assignment progress without the optional ones", () => {
  const list = [
    { section: "juspay-oa", problems: [{ completed: true, verified: true }, { completed: false }] },
    { section: "dsa-space", optional: true, problems: [{ completed: true }] },
  ];
  expect(tally(list)).toEqual({ done: 1, verified: 1, total: 2 });
  expect(countProblems(list)).toEqual({ done: 2, verified: 1, total: 3 });
  expect(inSection(list, "dsa-space")).toEqual([list[1]]);
});

it("reminds only students who still have to verify LeetCode", () => {
  const student = { email: "a@x.in", role: "student", onboardingComplete: true };
  expect(needsVerification(student)).toBe(true);
  for (const other of [
    { ...student, platform_data: { leetcode: { isVerified: true } } },
    { ...student, role: "admin" },
    { ...student, onboardingComplete: false },
    { email: "" },
  ]) expect(needsVerification(other)).toBe(false);
});

describe("things that come and go", () => {
  let store;
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", storage);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T12:00:00+05:30") });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ends the Juspay highlight after the day of the drive in India", () => {
    expect(driveIsOver(new Date("2027-01-05T23:59:00+05:30"))).toBe(false);
    expect(driveIsOver(new Date("2027-01-06T00:01:00+05:30"))).toBe(true);
  });

  it("stops the Juspay ring for the rest of the day once opened", () => {
    expect(openedToday()).toBe(false);
    markOpenedToday();
    expect(openedToday()).toBe(true);
    vi.setSystemTime(Date.now() + DAY);
    expect(openedToday()).toBe(false);
  });

  it("shows the LinkedIn bar every three days, per student, until they follow", () => {
    expect(SHOW_AFTER_MS).toBeGreaterThan(0);
    expect(isBarDue("asha")).toBe(true);
    markShown("asha");
    expect([isBarDue("asha"), isBarDue("ben")]).toEqual([false, true]);
    vi.setSystemTime(Date.now() + 3 * DAY);
    expect(isBarDue("asha")).toBe(true);
    markFollowed("asha");
    vi.setSystemTime(Date.now() + 100 * DAY);
    expect(isBarDue("asha")).toBe(false);
  });

  it("works when the browser blocks storage", () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    markOpenedToday();
    markShown("asha");
    expect([openedToday(), isBarDue("asha")]).toEqual([false, false]);
  });
});

describe("waiting for a submission on LeetCode", () => {
  it("asks LeetCode less while the student can't see our page, and least when they stay away", () => {
    const [here, away, longAway] = [
      nextCheckIn({ hidden: false, waitedMs: 0 }),
      nextCheckIn({ hidden: true, waitedMs: 0 }),
      nextCheckIn({ hidden: true, waitedMs: 5 * 60_000 }),
    ];
    expect(here).toBeLessThan(away);
    expect(away).toBeLessThan(longAway);
    // Ten minutes on our page stays under the server's limit of 100 checks.
    expect((10 * 60_000) / here).toBeLessThan(100);
  });

  it("gives up only when asking again can't help", () => {
    expect([401, 409, 410].every(endsChecking)).toBe(true);
    expect([undefined, 429, 500, 502, 503].some(endsChecking)).toBe(false);
  });

  it("counts nobody as verified after they sign out", () => {
    const verified = { platform_data: { leetcode: { isVerified: true } } };
    expect(isVerified({ ...verified, email: "a@x.in" })).toBe(true);
    expect(isVerified({ ...verified, email: "" })).toBe(false);
  });
});

describe("the Scores page", () => {
  const event = (kind, score, heldAt, extra) => ({ _id: `${kind}-${heldAt}`, kind, score, maxScore: 60, heldAt, ...extra });
  const contest = event("contest", 42, "2026-12-01");
  const oa = event("oa", null, "2026-12-12", { status: "absent" });
  const kinds = [{ kind: "contest", passMark: 70, average: 70 }];

  it("groups by milestone, leaves out empty ones and gives each score its own pass mark", () => {
    const groups = scoreGroups({
      milestones: [{ level: 1, name: "Milestone 1", kinds, events: [contest] }, { level: 2, name: "Milestone 2", kinds: [], events: [] }],
      oa: { held: 1, taken: 0, average: null, events: [oa] },
    });
    expect(groups.map((g) => g.id)).toEqual(["m1", "oa"]);
    expect(groups[0].events[0]).toMatchObject({ about: "Milestone 1 contest", summary: { passMark: 70 } });
    expect(groups[1].events[0]).toMatchObject({ about: "Juspay mock OA", summary: { passMark: null, held: 1 } });
  });

  it("says how many marks a pass was missed by, only for scores that count", () => {
    const short = (score, maxScore, passMark, status = "scored") => marksShort({ score, maxScore, status, summary: { passMark } });
    expect([short(62, 100, 70), short(70, 100, 70), short(69.5, 100, 70), short(7, 10, 70), short(50, 60, 85)]).toEqual([8, 0, 1, 0, 1]);
    expect([short(62, 100, 70, "at_home"), short(null, 100, 70, "absent"), short(30, 60, null)]).toEqual([null, null, null]);
  });

  it("compares with the last attempt that counts, so an absence is never a drop", () => {
    const attempt = (kind, score, status = "scored") => ({ kind, score, maxScore: 100, status });
    const first = attempt("contest", 40);
    const latest = attempt("contest", 62);
    const missed = attempt("contest", null, "absent");
    const home = attempt("contest", 90, "at_home");
    const events = [first, missed, home, attempt("mock", 95), latest];
    expect(changeSince(latest, events)).toEqual({ points: 22, from: first });
    expect([first, missed, home].map((e) => changeSince(e, events))).toEqual([null, null, null]);
  });

  it("says where a score was taken, and NA when nobody knows", () => {
    const line = (status, attendance) => heldLine({ status, attendance, heldAt: "2026-12-12" });
    expect([line("scored", "present"), line("scored", "home"), line("scored", "unknown"), line("pending", null)])
      .toEqual(["12 Dec 2026 · Class", "12 Dec 2026 · Home", "12 Dec 2026 · NA", "12 Dec 2026"]);
  });

  it("opens the latest one with a score, and never reads an absence as 0%", () => {
    expect(latestScored([contest, event("contest", 10, null), oa])).toBe(contest);
    expect(latestScored([oa])).toBe(oa);
    expect([percentOf(contest), percentOf(oa), statusLabel(oa)]).toEqual([70, null, "Absent"]);
  });
});

describe("the problem to solve next", () => {
  const problem = (key, priority, completed = false) => ({ key, priority, completed });
  const sets = (...lists) => lists.map((problems, i) => ({ slug: `set-${i + 1}`, title: `Set ${i + 1}`, problems }));

  it("is one asked in a Juspay OA, even from a later set", () => {
    const next = nextProblem(sets([problem("a", "practice")], [problem("b", "direct", true), problem("c", "direct")]));
    expect(next).toMatchObject({ key: "c", from: "Set 2", set: "set-2" });
  });

  it("is otherwise the first unsolved one, and nothing once all are solved", () => {
    expect(nextProblem(sets([problem("a", "practice", true), problem("b", "variation")])).key).toBe("b");
    expect(nextProblem(sets([problem("a", "direct", true)]))).toBeNull();
    expect(nextProblem([])).toBeNull();
  });
});

describe("what it takes to move up the leaderboard", () => {
  const entry = (userId, rank, milestone, questions, rating = null) => ({ userId, rank, milestone, questions, rating });
  const list = [entry("a", 1, 1, 200, 1600), entry("b", 2, 0, 180, 1500), entry("c", 2, 0, 180, 1500), entry("d", 4, 0, 179, 1400)];

  it("counts what is missing to the first student with a better rank", () => {
    expect(climb(list[3], list, "milestone")).toBe("2 more questions to move up");
    expect(climb(list[3], list, "rating")).toBe("101 more rating points to move up");
    expect(climb(list[2], list, "questions")).toBe("21 more questions to move up");
  });

  it("names the milestone when that is what separates them", () => {
    expect(climb(list[2], list, "milestone")).toBe("To move up, you need Milestone 1");
  });

  it("says nothing at the top, or when the student above is on another page", () => {
    expect(climb(list[0], list, "milestone")).toBeNull();
    expect(climb(list[3], [list[3]], "milestone")).toBeNull();
    expect(climb(list[3], list.slice(0, 2), "milestone")).toBeNull();
  });
});
