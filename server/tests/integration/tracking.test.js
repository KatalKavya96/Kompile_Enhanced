import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/services/leetcode.service.js", async (orig) => ({
  ...(await orig()),
  fetchLeetcodeOwnershipProfile: vi.fn(async () => ({ username: "x", aboutMe: "", realName: "" })),
}));

const { default: app } = await import("../../src/app.js");
const { PlatformProfile, User } = await import("../../src/models/user.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const { EventScore, HeldScore, MilestoneEvent } = await import("../../src/models/milestone.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { JobLock } = await import("../../src/models/jobLock.models.js");
const { evaluateManyMilestones, evaluateUserMilestones } = await import("../../src/services/milestone.service.js");
const { fetchLeetcodeOwnershipProfile } = await import("../../src/services/leetcode.service.js");
const { syncPlatform } = await import("../../src/services/profileSync.service.js");
const { catchUpMissedSync, nightlySyncState } = await import("../../src/jobs/profileSync.job.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");
const { readSheet } = await import("read-excel-file/node");
const { default: mongoose } = await import("mongoose");
const { default: parseCsv } = await import("csv-parse/sync").then((m) => ({ default: m.parse }));

beforeAll(() => connectTestDb("tracking"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const D = "nst.rishihood.edu.in";
const admin = async () => loginAs(app, await createUser({ role: "admin" }));
const student = async (handle, { questions = 200, verified = true, heatmap = [], ...extra } = {}) => {
  const user = await createUser({ connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: verified }], ...extra });
  await PlatformProfile.create({ userId: user._id, platform: "leetcode", handle, peakRating: 1500, heatmap, stats: { totalQuestions: questions } });
  return user;
};
const readCsv = (text) => parseCsv(text, { columns: true, bom: true });

describe("student list", () => {
  it.each([
    ["put", "/roster"], ["delete", "/roster/a@b.c"], ["get", "/setup"],
    ["get", "/students/export"], ["get", "/students/not-joined"], ["get", "/students/needs-help"],
    ["get", "/students/drop-off"], ["get", "/report"], ["get", "/report.pdf"], ["get", "/report.xlsx"],
  ])("%s %s is admin-only", async (method, path) => {
    expect((await request(app)[method](`/api/v1/admin${path}`)).status).toBe(401);
    const agent = await loginAs(app, await createUser());
    expect((await agent[method](`/api/v1/admin${path}`)).status).toBe(403);
  });

  it("adds and updates people, reports bad emails, and keeps columns left out later", async () => {
    const agent = await admin();
    const first = await agent.put("/api/v1/admin/roster").send({
      students: [{ email: `Asha@${D}`, name: "Asha", group: "G1", graduationYear: "2028" }, { email: "x@gmail.com" }, { email: 5 }],
    });
    expect(first.body.data).toEqual({ added: 1, updated: 0, invalid: ["x@gmail.com", "(no email)"], conflicts: [] });
    const again = await agent.put("/api/v1/admin/roster").send({ students: [{ email: `asha@${D}`, group: "G2" }] });
    expect(again.body.data).toMatchObject({ added: 0, updated: 1 });
    expect(await RosterEntry.findOne().lean()).toMatchObject({ email: `asha@${D}`, fullname: "Asha", group: "G2", graduationYear: 2028 });
    expect(await AuditLog.countDocuments({ action: "roster.upload" })).toBe(2);
  });

  it("links an enrollment number to one email for good", async () => {
    const agent = await loginAs(app, await createUser({ role: "admin" }));
    const put = async (students) => (await agent.put("/api/v1/admin/roster").send({ students })).body.data;
    expect(await put([
      { email: `a@${D}`, enrollmentNo: "9999010001.0", name: "A" },
      { email: `b@${D}`, enrollmentNo: "9999010001" },
      { email: `c@${D}`, enrollmentNo: "9.99901E+09" },
    ])).toMatchObject({ added: 3, conflicts: [{ email: `c@${D}` }, { email: `b@${D}`, reason: `number belongs to a@${D}` }] });
    expect((await put([{ email: `a@${D}`, enrollmentNo: "9999010009", group: "G1" }])).conflicts).toHaveLength(1);
    expect((await put([{ email: `a@${D}`, name: "Asha" }])).conflicts).toEqual([]);
    expect(await RosterEntry.findOne({ email: `a@${D}` }).lean()).toMatchObject({ enrollmentNo: "9999010001", fullname: "Asha", group: "G1" });
    await createUser({ email: `a@${D}` });
    const { students } = (await agent.get("/api/v1/admin/students?q=9999010001")).body.data;
    expect(students).toMatchObject([{ email: `a@${D}`, enrollmentNo: "9999010001" }]);
  });

  it("shows who hasn't joined, and drops them once they sign up", async () => {
    const agent = await admin();
    await agent.put("/api/v1/admin/roster").send({ students: [{ email: `in@${D}` }, { email: `out@${D}`, name: "Out" }] });
    await createUser({ email: `in@${D}` });
    const { students } = (await agent.get("/api/v1/admin/students/not-joined")).body.data;
    expect(students).toEqual([{ email: `out@${D}`, fullname: "Out", group: "", graduationYear: null }]);
    expect((await agent.get("/api/v1/admin/overview")).body.data.notJoined).toBe(1);
    expect((await agent.delete(`/api/v1/admin/roster/out@${D}`)).status).toBe(200);
    expect((await agent.delete(`/api/v1/admin/roster/out@${D}`)).status).toBe(404);
    expect((await agent.get("/api/v1/admin/students/not-joined")).body.data.students).toEqual([]);
  });
});

describe("progress", () => {
  it("lists predicted milestone, group and the last active day", async () => {
    const day = new Date("2026-12-20T00:00:00Z");
    const s = await student("one", { heatmap: [{ date: day, count: 2 }, { date: new Date("2026-12-24T00:00:00Z"), count: 0 }] });
    await RosterEntry.create({ email: s.email, group: "G7" });
    const { students } = (await (await admin()).get("/api/v1/admin/students")).body.data;
    expect(students[0]).toMatchObject({ group: "G7", predicted: 1, actual: 0, status: "Verified", lastActiveAt: day.toISOString() });
  });

  it("exports everyone, including people who haven't joined, with safe cells", async () => {
    const s = await student("two", { fullname: '=HYPERLINK("http://x","hi")' });
    await student("three", { verified: false, questions: 500 });
    await EventScore.create({ eventId: new mongoose.Types.ObjectId(), userId: s._id, level: 1, kind: "contest", score: 8, percent: 80 });
    await RosterEntry.create({ email: `late@${D}`, fullname: "Late, Student", graduationYear: 2028 });
    const res = await (await admin()).get("/api/v1/admin/students/export");
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="lcc-dsa-progress-/);
    expect(res.headers["cache-control"]).toBe("no-store");
    const rows = readCsv(res.text);
    expect(rows).toHaveLength(3);
    const byEmail = Object.fromEntries(rows.map((r) => [r.Email, r]));
    expect(byEmail[s.email]).toMatchObject({ Name: `'=HYPERLINK("http://x","hi")`, "Predicted milestone": "1", "M1 contest %": "80" });
    expect(rows.find((r) => r.LeetCode === "three")).toMatchObject({ Status: "Onboarded", "Predicted milestone": "0" });
    expect(byEmail[`late@${D}`]).toMatchObject({ Name: "Late, Student", Batch: "2024-28", Status: "Not joined", Questions: "" });
    expect(await AuditLog.countDocuments({ action: "students.export" })).toBe(1);
  });

  it("evaluates many students exactly like one at a time", async () => {
    const users = [await student("a", { questions: 10 }), await student("b", { questions: 300 }), await student("c", { verified: false })];
    const many = await evaluateManyMilestones(users);
    for (const u of users) expect(many.get(String(u._id))).toEqual(await evaluateUserMilestones(u._id));
  });
});

describe("where the batch drops off", () => {
  it("joins held scores, accounts and the student list, and lists attempts from home", async () => {
    const contest = await MilestoneEvent.create({ level: 1, kind: "contest", title: "C1", maxScore: 50, resultsFinal: true });
    const oa = await MilestoneEvent.create({ kind: "oa", title: "OA 1", maxScore: 100 });
    await MilestoneEvent.create({ level: 2, kind: "mock", title: "No scores yet", maxScore: 100 });
    const joined = await createUser();
    await RosterEntry.create([
      { email: joined.email, fullname: "Joined", enrollmentNo: "9999010001" },
      { email: `later@${D}`, fullname: "Later" }, { email: `silent@${D}`, fullname: "Silent" },
    ]);
    await EventScore.create({ eventId: contest._id, userId: joined._id, level: 1, kind: "contest", score: 40, percent: 80, attendance: "present" });
    await EventScore.create({ eventId: oa._id, userId: joined._id, kind: "oa", score: 55, percent: 55, attendance: "home" });
    await HeldScore.create({ eventId: contest._id, email: `later@${D}`, score: 45, attendance: "home" });

    const { total, stages, students } = (await (await admin()).get("/api/v1/admin/students/drop-off")).body.data;
    expect(total).toBe(3); // the admin isn't on the list and has no scores
    expect(stages).toMatchObject([{ id: "1:contest", passMark: 70, from: 3, sat: 1, passed: 1, events: [{ expected: 3, present: 1, home: 1, unknown: 0, none: 1 }] }]);
    const byName = Object.fromEntries(students.map((s) => [s.name, s]));
    expect(byName.Joined).toMatchObject({ userId: String(joined._id), enrollmentNo: "9999010001", stop: null, home: [{ title: "OA 1", score: 55, maxScore: 100 }] });
    expect(byName.Later).toMatchObject({ userId: null, stop: { step: "sit", reason: "home", best: 90 }, home: [{ title: "C1", score: 45, maxScore: 50 }] });
    expect(byName.Silent).toMatchObject({ stop: { step: "sit", reason: "none", best: null }, home: [] });
  });
});

describe("the batch report", () => {
  const download = async (agent, format, query = "") =>
    agent.get(`/api/v1/admin/report.${format}${query}`).buffer(true).parse((res, done) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c)).on("end", () => done(null, Buffer.concat(chunks)));
    });

  it("agrees with the drop-off page, and only the Excel file has names", async () => {
    const contest = await MilestoneEvent.create({ level: 1, kind: "contest", title: "C1", maxScore: 50, resultsFinal: true });
    const oa = await MilestoneEvent.create({ kind: "oa", title: "OA 3", maxScore: 80 });
    const joined = await student("one", { fullname: "=1+1" });
    await RosterEntry.create([
      { email: joined.email, enrollmentNo: "9999010001" }, { email: `later@${D}`, fullname: "Later" }, { email: `silent@${D}`, fullname: "Silent" },
    ]);
    await EventScore.create({ eventId: contest._id, userId: joined._id, level: 1, kind: "contest", score: 40, percent: 80, attendance: "present" });
    await HeldScore.create([
      { eventId: contest._id, email: `later@${D}`, score: 0, attendance: "absent" }, { eventId: oa._id, email: `later@${D}`, score: 20, attendance: "home" },
    ]);

    const agent = await admin();
    const report = (await agent.get("/api/v1/admin/report")).body.data;
    const dropOff = (await agent.get("/api/v1/admin/students/drop-off")).body.data;
    expect(report).toMatchObject({ total: 3, joined: 1, verified: 1, steps: dropOff.steps });
    expect(report.steps.map((s) => s.count)).toEqual([3, 1, 1]);
    expect(report.stops).toMatchObject([{ count: 2, reasons: [{ id: "absent", count: 1 }, { id: "none", count: 1 }] }]);
    expect(report.events).toMatchObject([{ title: "C1", absent: 1, none: 1, firstPasses: 1 }, { title: "OA 3", home: 1, absent: 0, none: 2, firstPasses: null }]);
    for (const own of ["Later", "Silent", D, "9999010001"]) expect(JSON.stringify(report)).not.toContain(own);

    const pdf = await download(agent, "pdf");
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");

    const sheet = await download(agent, "xlsx");
    expect(sheet.headers["content-disposition"]).toMatch(/attachment; filename="lcc-dsa-report-.*\.xlsx"/);
    expect(sheet.headers["cache-control"]).toBe("no-store");
    const rows = await readSheet(sheet.body, "Students");
    const cells = (name) => Object.fromEntries(rows[0].map((title, i) => [title, rows.find((r) => r[0] === name)[i]]));
    expect(rows).toHaveLength(4);
    expect(cells("=1+1")).toMatchObject({ "Enrollment no": "9999010001", "C1 (out of 50)": 40, "C1: where": "Class", "Best M1 contest": 0.8, "OA 3: where": "No result", Questions: 200 });
    expect(cells("Later")).toMatchObject({ "C1 (out of 50)": null, "C1: where": "Absent", "OA 3 (out of 80)": 20, Why: "Absent", "Joined the site": "No" });
    expect(await AuditLog.countDocuments({ action: "report.export" })).toBe(2);

    // Only the OA, in the page and in both files.
    const only = `?events=${oa._id}`;
    expect((await agent.get(`/api/v1/admin/report${only}`)).body.data).toMatchObject({ covers: { title: "OA 3" }, steps: [{ id: "all" }], stops: [], events: [{ title: "OA 3" }] });
    const part = await download(agent, "xlsx", only);
    expect(part.headers["content-disposition"]).toMatch(/lcc-dsa-report-oa-3-/);
    const [titles] = await readSheet(part.body, "Students");
    expect(titles).toContain("OA 3 (out of 80)");
    expect(titles.join()).not.toMatch(/C1|Where they are now/);
    expect((await download(agent, "pdf", "?milestone=1")).headers["content-disposition"]).toMatch(/lcc-dsa-report-milestone-1-/);
    expect((await agent.get("/api/v1/admin/report?milestone=5")).status).toBe(400);
  });

  it("works before anything has been held", async () => {
    const agent = await admin();
    expect((await agent.get("/api/v1/admin/report")).body.data).toMatchObject({ total: 0, stages: [], events: [] });
    for (const format of ["pdf", "xlsx"]) expect((await download(agent, format)).status).toBe(200);
  });
});

describe("students who need help", () => {
  const ago = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const synced = (user, fields) => PlatformProfile.updateOne({ userId: user._id }, { $set: { lastSyncedAt: new Date(), ...fields } });
  const listed = async () => {
    const { students } = (await (await admin()).get("/api/v1/admin/students/needs-help")).body.data;
    return Object.fromEntries(students.map((s) => [s.leetcode, s.reasons]));
  };

  it("lists each student under the right reason and leaves the rest out", async () => {
    await synced(await student("quiet", { heatmap: [{ date: ago(20), count: 1 }] }));
    await synced(await student("busy", { heatmap: [{ date: ago(1), count: 1 }], questions: 20 }));
    // Hides the calendar on LeetCode, but solved something yesterday.
    await synced(await student("hidden", { questions: 20 }), { recentAcSubmissions: [{ titleSlug: "two-sum", solvedAt: ago(1) }] });
    await student("typo", { verified: false });
    await student("unsynced");

    expect(await listed()).toEqual({
      quiet: { inactive: { days: 20 }, oneAway: { level: 1, type: "event_score", label: "Newton M1 contest", current: null, target: 70 } },
      typo: { unverified: "unverified" },
      unsynced: { notUpdating: { why: "never", days: null } },
    });
  });

  it("tells a username LeetCode doesn't know from an outage, until it's found again", async () => {
    const user = await student("ghost", { verified: false });
    const sync = (fetchRaw) =>
      syncPlatform({ userId: user._id, platform: "leetcode", username: "ghost", fetchRaw, transform: (raw) => raw });
    const fail = (statusCode) => async () => { throw Object.assign(new Error("no"), { statusCode }); };

    await expect(sync(fail(502))).rejects.toThrow();
    expect(await listed()).toEqual({ ghost: { unverified: "unverified" } });
    await expect(sync(fail(404))).rejects.toThrow();
    expect(await listed()).toEqual({ ghost: { unverified: "not_found" } });
    await sync(async () => ({ peakRating: null }));
    expect(await listed()).toEqual({ ghost: { unverified: "unverified" } });
  });

  it("forgets the old username's problem when an admin changes it", async () => {
    const user = await student("ghost");
    await User.updateOne({ _id: user._id }, { $set: { "connectedPlatforms.0.notFoundAt": new Date() } });
    expect(await listed()).toEqual({ ghost: { notUpdating: { why: "not_found", days: null } } });
    const res = await (await admin()).put(`/api/v1/admin/students/${user._id}/leetcode`).send({ handle: "found", reason: "typo in the name" });
    expect(res.status).toBe(200);
    expect(await listed()).toEqual({ found: { unverified: "unverified" } });
  });
});

describe("setup checks", () => {
  const check = async (agent, name) =>
    (await agent.get("/api/v1/admin/setup")).body.data.checks.find((c) => c.name === name);

  it("flags a single admin, a missing sheet and a blocked LeetCode", async () => {
    const agent = await admin();
    expect(await check(agent, "Second admin")).toMatchObject({ ok: false });
    expect((await check(agent, "Milestone sheets")).detail).toMatch(/leetcode-top-interview-150/);
    expect(await check(agent, "LeetCode")).toMatchObject({ ok: true });
    fetchLeetcodeOwnershipProfile.mockRejectedValueOnce(Object.assign(new Error("LeetCode is unavailable"), { statusCode: 502 }));
    expect(await check(agent, "LeetCode")).toMatchObject({ ok: false });
    await createUser({ role: "admin" });
    expect(await check(agent, "Second admin")).toMatchObject({ ok: true });
  });
});

describe("nightly sync on the setup page", () => {
  it("is fine with mistyped usernames and Codeforces trouble, and says how many", async () => {
    const agent = await admin();
    await AuditLog.create({
      actorType: "system", action: "sync.nightly", targetType: "job",
      after: { students: 12, attempted: 12, fresh: 7, failed: 5, leetcodeFailed: 2, leetcodeNotFound: 2 },
    });
    const { checks } = (await agent.get("/api/v1/admin/setup")).body.data;
    const sync = checks.find((c) => c.name === "Nightly sync");
    expect(sync.ok).toBe(true);
    expect(sync.detail).toContain("failed: 5 (2 with a LeetCode username that doesn't exist)");
  });
});

describe("missed nightly sync", () => {
  it("runs when the last one is over a day old, and not before", async () => {
    const now = new Date();
    expect(await catchUpMissedSync({ now, pauseMs: 0 })).toMatchObject({ students: 0 }); // never ran
    expect(await catchUpMissedSync({ now, pauseMs: 0 })).toBeNull();
    const later = new Date(now.getTime() + 27 * 60 * 60 * 1000);
    expect(await catchUpMissedSync({ now: later, pauseMs: 0 })).toMatchObject({ students: 0 });
  });
});

describe("nightly sync state for the outside watcher", () => {
  const hours = (n) => new Date(Date.now() + n * 60 * 60 * 1000);
  const ran = (after) => AuditLog.create({ actorType: "system", action: "sync.nightly", targetType: "job", after });
  const full = { students: 20, attempted: 20, fresh: 0, failed: 0, leetcodeFailed: 0, leetcodeNotFound: 0 };

  it("answers visitors with one word and nothing else", async () => {
    await ran(full);
    const res = await request(app).get("/api/v1/healthcheck/nightly");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ state: "ok" });
  });

  it("is late after 36 hours without a full run, and running while one is catching up", async () => {
    expect(await nightlySyncState()).toBe("late"); // never ran
    await ran(full);
    expect(await nightlySyncState(hours(35))).toBe("ok");
    expect(await nightlySyncState(hours(37))).toBe("late");
    await JobLock.create({ _id: "nightly-profile-sync", holder: "x", lockedUntil: hours(60) });
    expect(await nightlySyncState(hours(37))).toBe("running");
    expect(await nightlySyncState(hours(49))).toBe("late"); // it keeps dying halfway
  });

  it("doesn't count a run that LeetCode stopped", async () => {
    await ran({ ...full, stopped: "LeetCode asked us to slow down" });
    expect(await nightlySyncState()).toBe("late");
  });

  it.each([
    ["a few mistyped usernames", { failed: 6, leetcodeFailed: 6, leetcodeNotFound: 6 }, "ok"],
    ["two real failures", { failed: 2, leetcodeFailed: 2 }, "ok"],
    ["Codeforces refusing everyone", { failed: 20 }, "ok"],
    ["a fifth or more refused", { failed: 5, leetcodeFailed: 5 }, "failing"],
    ["nearly everyone not found", { failed: 18, leetcodeFailed: 18, leetcodeNotFound: 18 }, "failing"],
    ["a run from before LeetCode was counted apart", { failed: 5, leetcodeFailed: undefined, leetcodeNotFound: undefined }, "ok"],
  ])("%s", async (_, counts, state) => {
    await ran({ ...full, ...counts });
    expect(await nightlySyncState()).toBe(state);
  });
});
