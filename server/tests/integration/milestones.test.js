import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));

const { default: app } = await import("../../src/app.js");
const { User, PlatformProfile } = await import("../../src/models/user.models.js");
const { MilestoneLevel, MilestoneAward, MilestoneSubmission, EventScore, HeldScore } = await import("../../src/models/milestone.models.js");
const { addBadgeRequirements, getMilestoneLevels } = await import("../../src/services/milestone.service.js");
const { Room } = await import("../../src/models/room.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const { AssignmentProgress } = await import("../../src/models/assignmentProgress.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { clearRankingsCache } = await import("../../src/services/rankings.service.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("milestones");
  await Promise.all([MilestoneAward.init(), MilestoneSubmission.init(), EventScore.init(), HeldScore.init()]);
});
beforeEach(async () => {
  clearRankingsCache(); // profiles read the leaderboard's saved rows
  await resetDb();
});
afterAll(() => disconnectTestDb());

// A student with a verified LeetCode account and synced stats.
async function student({ questions = 0, peak = null, verified = true } = {}) {
  const user = await createUser({
    connectedPlatforms: [{ platform: "leetcode", username: "lc_" + Math.random().toString(36).slice(2, 8), isVerified: verified }],
  });
  const handle = user.connectedPlatforms[0].username;
  await PlatformProfile.create({
    userId: user._id, platform: "leetcode", handle, syncStatus: "success",
    stats: { totalQuestions: questions }, peakRating: peak, lastSyncedAt: new Date(),
  });
  return user;
}

const admin = () => createUser({ role: "admin" });

async function newtonEvent(adminAgent, { level = 1, kind = "contest", maxScore = 100 } = {}) {
  const res = await adminAgent.post("/api/v1/admin/milestones/events").send({
    level, kind, title: `M${level} ${kind}`, heldAt: "2026-12-01", maxScore,
  });
  expect(res.status).toBe(201);
  return res.body.data.event._id;
}

describe("admin-only endpoints", () => {
  it("are closed to students and anonymous users", async () => {
    expect((await request(app).get("/api/v1/admin/milestones/events")).status).toBe(401);
    const agent = await loginAs(app, await student());
    expect((await agent.get("/api/v1/admin/milestones/events")).status).toBe(403);
    expect((await agent.post("/api/v1/admin/milestones/events").send({ level: 1 })).status).toBe(403);
  });
});

describe("full milestone flow", () => {
  it("student reaches M1: predicted → Newton score → submit → admin approves → permanent award", async () => {
    const s = await student({ questions: 160 });
    const a = await admin();
    const sAgent = await loginAs(app, s);
    const aAgent = await loginAs(app, a);

    let me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me).toMatchObject({ actual: 0, predicted: 1, canSubmit: false });
    const progress = (await sAgent.get("/api/v1/milestones/me/progress")).body.data;
    expect(progress).toMatchObject({ actual: 0, next: { level: 1 }, percent: 50 });
    expect(me.progress).toEqual(progress);
    expect((await request(app).get("/api/v1/milestones/me/progress")).status).toBe(401);
    expect((await sAgent.post("/api/v1/milestones/submit")).status).toBe(400);

    const eventId = await newtonEvent(aAgent);
    const scores = await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({
      scores: [{ email: s.email.toUpperCase(), score: 72 }, { email: "nobody@example.com", score: 50 }, { username: s.username, score: 999 }],
    });
    expect(scores.body.data).toMatchObject({ saved: 1, unknown: ["nobody@example.com"] });
    expect(scores.body.data.invalid).toHaveLength(1);

    me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me.canSubmit).toBe(true);
    const submit = await sAgent.post("/api/v1/milestones/submit");
    expect(submit.status).toBe(201);
    expect((await sAgent.post("/api/v1/milestones/submit")).status).toBe(409);

    const pending = (await aAgent.get("/api/v1/admin/milestones/submissions")).body.data.submissions;
    expect(pending).toHaveLength(1);
    const approve = await aAgent.post(`/api/v1/admin/milestones/submissions/${pending[0]._id}/approve`);
    expect(approve.status).toBe(200);
    expect((await aAgent.post(`/api/v1/admin/milestones/submissions/${pending[0]._id}/approve`)).status).toBe(409);

    me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me).toMatchObject({ actual: 1, nextLevel: 2 });
    expect(await MilestoneAward.countDocuments({ userId: s._id })).toBe(1);
    const actions = (await AuditLog.find().lean()).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["milestone.event.create", "milestone.score.add", "milestone.submit", "milestone.award"]));
  });

  it("counts the best attempt across a level's contests", async () => {
    const s = await student({ questions: 160 });
    const aAgent = await loginAs(app, await admin());
    const first = await newtonEvent(aAgent);
    const retest = await newtonEvent(aAgent);
    await aAgent.post(`/api/v1/admin/milestones/events/${first}/scores`).send({ scores: [{ email: s.email, score: 75 }] });
    await aAgent.post(`/api/v1/admin/milestones/events/${retest}/scores`).send({ scores: [{ email: s.email, score: 40 }] });
    const me = (await (await loginAs(app, s)).get("/api/v1/milestones/me")).body.data;
    expect(me.canSubmit).toBe(true);
    expect(me.levels[0].criteria.find((c) => c.type === "event_score")).toMatchObject({ current: 75, average: 57.5, attempts: 2, met: true });
    const shown = await request(app).get(`/api/v1/milestones/user/${s.username}`);
    expect(shown.status).toBe(200);
    expect(shown.text).not.toMatch(/average|percent/i);

    await aAgent.post(`/api/v1/admin/milestones/events/${first}/scores`).send({ scores: [{ email: "later@nst.rishihood.edu.in", score: 90 }] });
    const { results } = (await aAgent.get(`/api/v1/admin/milestones/events/${first}/results`)).body.data;
    expect(results).toMatchObject([
      { email: "later@nst.rishihood.edu.in", joined: false, score: 90, highest: 90, average: 90, attempts: 1 },
      { email: s.email, joined: true, score: 75, highest: 75, average: 57.5, attempts: 2 },
    ]);
    const sAgent = await loginAs(app, s);
    expect((await sAgent.get(`/api/v1/admin/milestones/events/${first}/results`)).status).toBe(403);
  });

  it("lets an admin correct an event's title and date, and nothing else", async () => {
    const aAgent = await loginAs(app, await admin());
    const url = `/api/v1/admin/milestones/events/${await newtonEvent(aAgent)}`;
    expect((await aAgent.patch(url).send({ title: "M1 contest 1" })).status).toBe(400);
    const res = await aAgent.patch(url).send({ title: " M1 contest 1 ", heldAt: "2026-11-20", maxScore: 5, level: 2 });
    expect(res.status).toBe(200);
    const [event] = (await aAgent.get("/api/v1/admin/milestones/events")).body.data.events;
    expect(event).toMatchObject({ title: "M1 contest 1", heldAt: "2026-11-20T00:00:00.000Z", maxScore: 100, level: 1 });
    expect(await AuditLog.countDocuments({ action: "milestone.event.change" })).toBe(1);
    const sAgent = await loginAs(app, await student());
    expect((await sAgent.patch(url).send({ title: "x", heldAt: "2026-11-20" })).status).toBe(403);
  });

  it("students see every held event, scored or not", async () => {
    const s = await student();
    const aAgent = await loginAs(app, await admin());
    const events = "/api/v1/admin/milestones/events";
    const first = await newtonEvent(aAgent);
    await newtonEvent(aAgent, { level: 2, kind: "mock" });
    const undated = await aAgent.post(events).send({ level: 1, kind: "contest", title: "M1 retest", heldAt: "", maxScore: 100 });
    expect(undated.body.data.event).toMatchObject({ heldAt: null, resultsFinal: false });
    await aAgent.post(events).send({ level: 1, kind: "contest", title: "Next year", heldAt: "2099-01-01", maxScore: 100 });
    await aAgent.post(`${events}/${first}/scores`).send({ scores: [{ email: s.email, score: 0 }] });
    const sAgent = await loginAs(app, s);
    const seen = async () => (await sAgent.get("/api/v1/milestones/me")).body.data.events.map((e) => [e.title, e.score, e.status]);
    expect(await seen()).toEqual([["M1 contest", 0, "scored"], ["M1 retest", null, "pending"], ["M2 mock", null, "not_eligible_yet"]]);
    await aAgent.patch(`${events}/${undated.body.data.event._id}`).send({ title: "M1 retest", heldAt: null, resultsFinal: true });
    expect(await seen()).toEqual([["M1 contest", 0, "scored"], ["M1 retest", null, "missing"], ["M2 mock", null, "not_eligible"]]);
  });

  it("the home page shows a student their own next contest, what is left and their rank", async () => {
    const [s, passed] = [await student({ questions: 160 }), await student({ questions: 300, peak: 1700 })];
    await MilestoneAward.create({ userId: passed._id, level: 1 });
    const aAgent = await loginAs(app, await admin());
    const events = "/api/v1/admin/milestones/events";
    const first = await newtonEvent(aAgent);
    await aAgent.post(`${events}/${first}/scores`).send({ scores: [{ email: s.email, score: 57 }] });
    const [sAgent, passedAgent] = [await loginAs(app, s), await loginAs(app, passed)];
    const home = async (agent) => (await agent.get("/api/v1/milestones/me/home")).body.data;

    const before = await home(sAgent);
    expect(before.contest).toMatchObject({ level: 1, kind: "contest", heldAt: null, passMark: 70 });
    expect(before.progress.tasks.find((t) => t.type === "event_score")).toMatchObject({ current: 57, marksLeft: 13 });
    expect(before).toMatchObject({ canSubmit: false, waitingForReview: false });

    const retest = (await aAgent.post(events).send({ level: 1, kind: "contest", title: "M1 contest 3", heldAt: "2099-01-16T10:00+05:30", maxScore: 100 })).body.data.event;
    expect(retest).toMatchObject({ heldAt: "2099-01-16T04:30:00.000Z", hasStartTime: true });
    expect((await home(sAgent)).contest).toMatchObject({ level: 1, heldAt: "2099-01-16T04:30:00.000Z", hasStartTime: true });
    expect((await home(passedAgent)).contest).toMatchObject({ level: 2, kind: "mock", heldAt: null });

    await aAgent.patch(`${events}/${retest._id}`).send({ title: "M1 contest 3", heldAt: "2099-01-17" });
    expect((await home(sAgent)).contest).toMatchObject({ heldAt: "2099-01-17T00:00:00.000Z", hasStartTime: false });
    expect((await request(app).get("/api/v1/milestones/me/home")).status).toBe(401);
  });

  it("an admin can change one pass mark, and it applies at once", async () => {
    const s = await student({ questions: 300, peak: 1700 });
    await MilestoneAward.create({ userId: s._id, level: 1 });
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent, { level: 2, kind: "mock" });
    await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: s.email, score: 84 }] });
    const sAgent = await loginAs(app, s);
    const canSubmit = async () => (await sAgent.get("/api/v1/milestones/me")).body.data.canSubmit;
    expect(await canSubmit()).toBe(false); // M2 needs 85

    const url = "/api/v1/admin/milestones/levels/2/pass-mark";
    expect((await sAgent.patch(url).send({ kind: "mock", minPercent: 1 })).status).toBe(403);
    for (const minPercent of [0, 101, "80", null]) {
      expect((await aAgent.patch(url).send({ kind: "mock", minPercent })).status).toBe(400);
    }
    expect((await aAgent.patch(url).send({ kind: "contest", minPercent: 80 })).status).toBe(404);
    expect((await aAgent.patch(url).send({ kind: "mock", minPercent: 80 })).status).toBe(200);
    expect(await canSubmit()).toBe(true);
    expect(await AuditLog.findOne({ action: "milestone.passmark.change" }).lean()).toMatchObject({
      before: { level: 2, kind: "mock", minPercent: 85 }, after: { minPercent: 80 },
    });
  });

  it("deleting an event removes its scores, keeps awards and records what was removed", async () => {
    const s = await student({ questions: 160 });
    const aAgent = await loginAs(app, await admin());
    const [wrong, right] = [await newtonEvent(aAgent, { maxScore: 5 }), await newtonEvent(aAgent)];
    const email = "later@nst.rishihood.edu.in";
    await aAgent.post(`/api/v1/admin/milestones/events/${wrong}/scores`).send({ scores: [{ email: s.email, score: 5 }, { email, score: 4 }] });
    await aAgent.post(`/api/v1/admin/milestones/events/${right}/scores`).send({ scores: [{ email: s.email, score: 90 }] });
    await MilestoneAward.create({ userId: s._id, level: 1 });

    const sAgent = await loginAs(app, s);
    expect((await sAgent.delete(`/api/v1/admin/milestones/events/${wrong}`)).status).toBe(403);
    expect((await aAgent.delete(`/api/v1/admin/milestones/events/${wrong}`)).body.data.removed).toBe(2);
    expect((await aAgent.delete(`/api/v1/admin/milestones/events/${wrong}`)).status).toBe(404);

    const me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me).toMatchObject({ actual: 1, bestEventPercent: { "1:contest": 90 } });
    expect(await HeldScore.countDocuments()).toBe(0);
    const [event] = (await aAgent.get("/api/v1/admin/milestones/events")).body.data.events;
    expect(event).toMatchObject({ _id: right, scoreCount: 1, heldCount: 0 });
    const { before } = await AuditLog.findOne({ action: "milestone.event.delete" }).lean();
    expect(before).toMatchObject({ maxScore: 5, scores: [{ score: 5 }], held: [{ email, score: 4 }] });
  });

  it("refuses approval if a score was corrected below the cut-off after submitting", async () => {
    const s = await student({ questions: 160 });
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: s.email, score: 80 }] });
    await (await loginAs(app, s)).post("/api/v1/milestones/submit");
    await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: s.email, score: 60 }] });
    expect(await AuditLog.countDocuments({ action: "milestone.score.change" })).toBe(1);
    const [sub] = (await aAgent.get("/api/v1/admin/milestones/submissions")).body.data.submissions;
    expect((await aAgent.post(`/api/v1/admin/milestones/submissions/${sub._id}/approve`)).status).toBe(409);
    expect(await MilestoneAward.countDocuments()).toBe(0);
  });

  it("rejection needs a note and lets the student submit again", async () => {
    const s = await student({ questions: 160 });
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: s.email, score: 90 }] });
    const sAgent = await loginAs(app, s);
    await sAgent.post("/api/v1/milestones/submit");
    const [sub] = (await aAgent.get("/api/v1/admin/milestones/submissions")).body.data.submissions;
    expect((await aAgent.post(`/api/v1/admin/milestones/submissions/${sub._id}/reject`).send({})).status).toBe(400);
    expect((await aAgent.post(`/api/v1/admin/milestones/submissions/${sub._id}/reject`).send({ note: "Wrong account" })).status).toBe(200);
    expect((await sAgent.post("/api/v1/milestones/submit")).status).toBe(201);
  });

  it("unverified LeetCode accounts can't submit", async () => {
    const s = await student({ questions: 900, verified: false });
    const res = await (await loginAs(app, s)).post("/api/v1/milestones/submit");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Verify your LeetCode/);
  });
});

describe("passing a student without a request", () => {
  const award = (agent, id, level) => agent.post(`/api/v1/admin/milestones/students/${id}/award`).send({ level });

  // A student who meets everything for M1, and an admin signed in.
  async function ready(facts = { questions: 160 }) {
    const s = await student(facts);
    const a = await admin();
    const aAgent = await loginAs(app, a);
    const eventId = await newtonEvent(aAgent);
    const score = (value) =>
      aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: s.email, score: value }] });
    await score(80);
    return { s, a, aAgent, score };
  }
  const listed = async (agent) =>
    (await agent.get("/api/v1/admin/students?ready=true")).body.data.students.map((x) => [x.username, x.readyFor]);

  it("awards the next level, once, and records who gave it", async () => {
    const { s, a, aAgent } = await ready();
    expect(await listed(aAgent)).toEqual([[s.username, 1]]);

    const results = await Promise.all([award(aAgent, s._id, 1), award(aAgent, s._id, 1)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await award(aAgent, s._id, 1)).body.message).toMatch(/already has Milestone 1/);

    const [given, ...others] = await MilestoneAward.find({ userId: s._id }).lean();
    expect(others).toEqual([]);
    expect(given).toMatchObject({ level: 1, approvedBy: a._id, snapshot: { predictedMet: true, validationMet: true } });
    const audits = await AuditLog.find({ action: "milestone.award" }).lean();
    expect(audits).toMatchObject([{ actorId: a._id, targetId: s._id, after: { level: 1, withoutRequest: true } }]);
    expect(await listed(aAgent)).toEqual([]);
    expect((await (await loginAs(app, s)).get("/api/v1/milestones/me")).body.data).toMatchObject({ actual: 1, nextLevel: 2 });
  });

  it("settles a request that was already waiting", async () => {
    const { s, a, aAgent } = await ready();
    await (await loginAs(app, s)).post("/api/v1/milestones/submit");
    expect((await award(aAgent, s._id, 1)).status).toBe(201);
    const [request] = await MilestoneSubmission.find({ userId: s._id }).lean();
    expect(request).toMatchObject({ status: "approved", reviewedBy: a._id });
    expect(await MilestoneAward.findOne({ userId: s._id }).lean()).toMatchObject({ submissionId: request._id });
    expect((await aAgent.get("/api/v1/admin/milestones/submissions")).body.data.submissions).toEqual([]);
  });

  it("refuses when a requirement is missing, and leaves a waiting request alone", async () => {
    const { s, aAgent, score } = await ready();
    await (await loginAs(app, s)).post("/api/v1/milestones/submit");
    await score(60);
    const res = await award(aAgent, s._id, 1);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Newton M1 contest/);
    expect(await listed(aAgent)).toEqual([]);
    expect((await award(aAgent, s._id, 2)).body.message).toMatch(/Milestone 1 comes first/);
    expect((await award(aAgent, s._id, 9)).status).toBe(400);
    expect(await MilestoneSubmission.countDocuments({ status: "pending" })).toBe(1);
    expect(await MilestoneAward.countDocuments()).toBe(0);
  });

  it("refuses an account whose LeetCode isn't verified", async () => {
    const { s, aAgent } = await ready({ questions: 900, verified: false });
    const res = await award(aAgent, s._id, 1);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/verified their LeetCode/);
    expect(await listed(aAgent)).toEqual([]);
  });

  it("is closed to students, and admins can't pass themselves", async () => {
    const { s, a, aAgent } = await ready();
    expect((await award(await loginAs(app, s), s._id, 1)).status).toBe(403);
    expect((await award(request(app), s._id, 1)).status).toBe(401);
    const own = await award(aAgent, a._id, 1);
    expect(own.status).toBe(403);
    expect(own.body.message).toMatch(/Another admin/);
    expect((await award(aAgent, "507f1f77bcf86cd799439011", 1)).status).toBe(404);
    expect(await MilestoneAward.countDocuments()).toBe(0);
  });

  it("doesn't call M5 ready, because the site can't check it", async () => {
    const { s, aAgent } = await ready();
    await MilestoneAward.insertMany([1, 2, 3, 4].map((level) => ({ userId: s._id, level })));
    const refused = await award(aAgent, s._id, 5);
    expect(refused.body.message).toBe("Not every requirement is met yet: LeetCode Guardian badge");
    await PlatformProfile.updateOne({ userId: s._id }, { $set: { contestBadge: "Guardian" } });
    expect(await listed(aAgent)).toEqual([]);
    expect((await award(aAgent, s._id, 5)).status).toBe(201);
  });
});

describe("badge requirements on a database seeded before them", () => {
  it("are added once, keeping the pass mark an admin chose", async () => {
    await getMilestoneLevels();
    await MilestoneLevel.updateMany({}, { $pull: { criteria: { type: { $in: ["contest_badge", "admin_check"] } } } });
    await MilestoneLevel.updateOne({ level: 4 }, { $set: { "criteria.0.minPercent": 80 } });
    const others = () => MilestoneLevel.find({ level: { $lte: 3 } }).select("criteria").lean();
    const before = await others();

    expect(await addBadgeRequirements()).toEqual([4, 5]);
    expect(await addBadgeRequirements()).toEqual([]);
    const [m4, m5] = await MilestoneLevel.find({ level: { $gte: 4 } }).sort({ level: 1 }).lean();
    expect(m4.criteria).toMatchObject([{ type: "contest_badge", badge: "Knight" }, { type: "event_score", minPercent: 80 }]);
    expect(m5.criteria).toMatchObject([{ type: "contest_badge", badge: "Guardian" }, { type: "admin_check" }]);
    expect(await others()).toEqual(before);
  });
});

describe("scores for students who haven't joined", () => {
  const email = "later@nst.rishihood.edu.in";
  const upload = (agent, eventId, scores) =>
    agent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores });

  it("are kept by college email, can be corrected, and arrive at sign-in", async () => {
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent, { maxScore: 50 });
    const first = await upload(aAgent, eventId, [
      { email: " Later@NST.rishihood.edu.in ", score: 20 },
      { email: "typo@gmail.com", score: 40 },
      { username: "nobody", score: 40 },
    ]);
    expect(first.body.data).toMatchObject({ saved: 0, held: 1, unknown: ["typo@gmail.com", "nobody"] });
    expect((await upload(aAgent, eventId, [{ email, score: 40 }])).body.data.held).toBe(1);
    expect((await upload(aAgent, eventId, [{ email, score: 40 }])).body.data).toMatchObject({ held: 0, unchanged: 1 });
    expect((await aAgent.get("/api/v1/admin/milestones/events")).body.data.events[0].heldCount).toBe(1);
    expect((await aAgent.get(`/api/v1/admin/milestones/events/${eventId}/results`)).body.data.results).toEqual([
      { email, enrollmentNo: null, name: "", joined: false, score: 40, attendance: "unknown", highest: 80, average: 80, attempts: 1 },
    ]);

    const s = await createUser({ email });
    expect(await EventScore.countDocuments()).toBe(0); // an account alone proves nothing
    await loginAs(app, s);
    expect(await EventScore.findOne({ userId: s._id }).lean()).toMatchObject({ score: 40, percent: 80, level: 1, kind: "contest" });
    expect(await HeldScore.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: "milestone.score.apply", targetId: s._id })).toBe(1);
    expect(await MilestoneAward.countDocuments()).toBe(0);
  });

  it("can be uploaded by enrollment number, through the student list", async () => {
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    const s = await createUser();
    await RosterEntry.create([
      { email, enrollmentNo: "9999010001", fullname: "Later" },
      { email: s.email, enrollmentNo: "9999010002" },
    ]);
    const res = await upload(aAgent, eventId, [
      { enrollmentNo: "9999010001.0", score: 80 }, { enrollmentNo: 9999010002, score: 60 }, { enrollmentNo: "9999010003", score: 90 },
    ]);
    expect(res.body.data).toMatchObject({ saved: 1, held: 1, unknown: ["9999010003"], invalid: [] });
    expect((await aAgent.get(`/api/v1/admin/milestones/events/${eventId}/results`)).body.data.results).toMatchObject([
      { email, enrollmentNo: "9999010001", name: "Later", joined: false, highest: 80 },
      { email: s.email, enrollmentNo: "9999010002", joined: true, highest: 60 },
    ]);
  });

  it("say where they were taken, and count from home only in an OA", async () => {
    const aAgent = await loginAs(app, await admin());
    const s = await student();
    const sAgent = await loginAs(app, s);
    const events = "/api/v1/admin/milestones/events";
    const taken = {};
    for (const [title, attendance] of [["OA 1", "Class"], ["OA 2", "Home"], ["OA 3", "NA"], ["OA 4", undefined], ["OA 5", "Absent"]]) {
      const { event } = (await aAgent.post(events).send({ kind: "oa", title, heldAt: "2026-12-01", maxScore: 60 })).body.data;
      await upload(aAgent, event._id, [{ email: s.email, score: attendance === "Absent" ? "" : 30, attendance }]);
      taken[title] = event._id;
    }
    // A corrected score keeps where it was taken.
    await upload(aAgent, taken["OA 2"], [{ email: s.email, score: 60 }]);
    // One saved before attendance existed doesn't claim to be from class.
    await EventScore.collection.updateOne({ kind: "oa", attendance: "present" }, { $unset: { attendance: "" } });

    const { oa } = (await sAgent.get("/api/v1/milestones/me/scores")).body.data;
    const of = (title) => oa.events.find((e) => e.title === title);
    expect(["OA 1", "OA 2", "OA 3", "OA 4", "OA 5"].map((t) => [of(t).status, of(t).attendance])).toEqual([
      ["scored", "unknown"], ["scored", "home"], ["scored", "unknown"], ["scored", "unknown"], ["absent", "absent"],
    ]);
    expect(oa).toMatchObject({ held: 5, taken: 4, highest: 100, average: 62.5 });
    const { results } = (await aAgent.get(`${events}/${taken["OA 2"]}/results`)).body.data;
    expect(results).toMatchObject([{ attendance: "home", highest: 100, average: 62.5 }]);
  });

  it("don't count when taken at home, or when the student was absent", async () => {
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    const s = await student({ questions: 160 });
    const send = async (scores) => (await upload(aAgent, eventId, scores)).body.data;
    await send([{ email: s.email, score: 90 }, { email, score: 95 }]);
    const sAgent = await loginAs(app, s);
    const me = async () => (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect((await me()).canSubmit).toBe(true);

    expect(await send([{ email: s.email, score: 90, attendance: "Home" }, { email, score: 95, attendance: " home " }]))
      .toMatchObject({ saved: 1, held: 1 });
    // A correction without the column keeps the mark at home.
    expect(await send([{ email: s.email, score: 92 }])).toMatchObject({ saved: 1 });
    const now = await me();
    expect(now).toMatchObject({ canSubmit: false, bestEventPercent: {} });
    expect(now.events).toMatchObject([{ score: 92, status: "at_home" }]);
    expect((await sAgent.post("/api/v1/milestones/submit")).status).toBeGreaterThanOrEqual(400);
    const results = async () => (await aAgent.get(`/api/v1/admin/milestones/events/${eventId}/results`)).body.data.results;
    expect((await results()).map((r) => [r.score, r.attendance, r.highest, r.average])).toEqual([[95, "home", null, null], [92, "home", null, null]]);

    // The mark survives the first sign-in.
    const later = await createUser({ email });
    await loginAs(app, later);
    expect(await EventScore.findOne({ userId: later._id }).lean()).toMatchObject({ score: 95, attendance: "home" });

    // Marking someone absent replaces the score in place.
    await send([{ email: "gone@nst.rishihood.edu.in", score: 0 }]);
    expect(await send([
      { email: s.email, score: "", attendance: "Absent" },
      { email: "gone@nst.rishihood.edu.in", score: 0, attendance: "absent" },
      { email: "never@nst.rishihood.edu.in", score: 0, attendance: "absent" },
      { email, score: 95, attendance: "absent" },
      { email, score: 80, attendance: "Not marked" },
    ])).toMatchObject({ saved: 1, held: 2, unchanged: 0, invalid: [email, email] });
    expect((await me()).events).toMatchObject([{ score: null, status: "absent" }]);
    expect((await results()).map((r) => r.attendance).sort()).toEqual(["absent", "absent", "absent", "home"]);
    expect(await send([{ email: s.email, score: 0 }])).toMatchObject({ unchanged: 1 });
    // A mark for someone listed as absent means they were there after all.
    await send([{ email: s.email, score: 75 }]);
    expect(await me()).toMatchObject({ canSubmit: true, bestEventPercent: { "1:contest": 75 } });
  });

  it("never replace a score entered after the student joined", async () => {
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    await upload(aAgent, eventId, [{ email, score: 90 }]);
    const s = await createUser({ email });
    await upload(aAgent, eventId, [{ email, score: 60 }]);
    await loginAs(app, s);
    expect((await EventScore.findOne({ userId: s._id }).lean()).score).toBe(60);
    expect(await HeldScore.countDocuments()).toBe(0);
  });

  it("reach a student who was already signed in when they open Milestones", async () => {
    const aAgent = await loginAs(app, await admin());
    const eventId = await newtonEvent(aAgent);
    const s = await createUser({ email });
    const sAgent = await loginAs(app, s);
    await HeldScore.create({ eventId, email, score: 75 });
    const me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me.bestEventPercent).toEqual({ "1:contest": 75 });
  });
});

describe("permanence and locking", () => {
  it("awards can't be edited or deleted", async () => {
    const s = await student();
    await MilestoneAward.create({ userId: s._id, level: 1 });
    await expect(MilestoneAward.updateOne({ userId: s._id }, { level: 3 })).rejects.toThrow(/permanent/);
    await expect(MilestoneAward.deleteMany({})).rejects.toThrow(/permanent/);
    await expect(MilestoneAward.create({ userId: s._id, level: 1 })).rejects.toMatchObject({ code: 11000 });
  });

  it("locks the LeetCode handle after the first award", async () => {
    const s = await student();
    const agent = await loginAs(app, s);
    expect((await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "first_change" })).status).toBe(200);
    await MilestoneAward.create({ userId: s._id, level: 1 });
    const res = await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "second_change" });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/locked/);
    // Other profile fields still save.
    expect((await agent.put("/api/v1/users/update-basic-info").send({ bio: "hello" })).status).toBe(200);
  });

  it("public view shows the actual milestone but hides the predicted one", async () => {
    const s = await student({ questions: 300, peak: 1700 });
    await MilestoneAward.create({ userId: s._id, level: 1 });
    const anon = await request(app).get(`/api/v1/milestones/user/${s.username}`);
    expect(anon.body.data.actual).toBe(1);
    expect(anon.body.data.badge).toMatchObject({ level: 1, name: "Milestone 1" });
    expect(anon.body.data.predicted).toBeUndefined();
    const self = await (await loginAs(app, s)).get(`/api/v1/milestones/user/${s.username}`);
    expect(self.body.data.predicted).toBe(2);
  });
});

describe("scores on a profile", () => {
  it("only the student and admins get them, and OA mocks never count towards a milestone", async () => {
    const s = await student({ questions: 300, peak: 1700 });
    const aAgent = await loginAs(app, await admin());
    const events = "/api/v1/admin/milestones/events";
    const add = (body) => aAgent.post(events).send({ heldAt: "2026-12-01", maxScore: 100, ...body });
    expect((await add({ kind: "contest", title: "No level" })).status).toBe(400);
    const oa = (await add({ kind: "oa", title: "OA 1", level: 1 })).body.data.event;
    expect(oa.level).toBeNull();
    // One score from the account, one held until the student opens the profile.
    await aAgent.post(`${events}/${oa._id}/scores`).send({ scores: [{ email: s.email, score: 95 }] });
    const contest = await newtonEvent(aAgent);
    const sAgent = await loginAs(app, s);
    await HeldScore.create({ eventId: contest, email: s.email, score: 40 });

    const url = `/api/v1/milestones/user/${s.username}`;
    const own = (await sAgent.get(url)).body.data.scores;
    expect(own.oa).toMatchObject({ held: 1, taken: 1, average: 95 });
    expect(own.oa.events[0]).toMatchObject({ title: "OA 1", score: 95 });
    expect(own.milestones[0]).toMatchObject({ level: 1, kinds: [{ kind: "contest", held: 1, taken: 1, average: 40 }] });
    expect((await aAgent.get(url)).body.data.scores).toEqual(own);
    expect((await sAgent.get("/api/v1/milestones/me/scores")).body.data).toEqual(own);

    await RosterEntry.create({ email: s.email, enrollmentNo: "9999010001" });
    await AssignmentProgress.create({ _id: s._id, solved: { "nst-0alal6v84fqd": { verified: false }, "lc-maximal-network-rank": { verified: true }, "lc-sum-of-distances-in-tree": { verified: true } } });
    const mine = (await sAgent.get(url)).body.data;
    expect(mine).toMatchObject({ enrollmentNo: "9999010001", next: { level: 1 }, practice: { juspay: { done: 1 }, assignments: { done: 1 } } });

    const classmate = await loginAs(app, await student());
    const theirs = (await classmate.get("/api/v1/milestones/me/scores")).body.data;
    expect(theirs.oa).toMatchObject({ held: 1, taken: 0, average: null, events: [{ title: "OA 1", score: null }] });
    expect((await request(app).get("/api/v1/milestones/me/scores")).status).toBe(401);
    for (const viewer of [classmate, request(app)]) {
      const { data } = (await viewer.get(url)).body;
      for (const key of ["scores", "next", "practice", "enrollmentNo", "predicted"]) expect(data).not.toHaveProperty(key);
      expect(JSON.stringify(data)).not.toContain("OA 1");
    }

    const me = (await sAgent.get("/api/v1/milestones/me")).body.data;
    expect(me.canSubmit).toBe(false); // 95 on the OA doesn't make up for 40 in the contest
    expect(me.levels[0].criteria.find((c) => c.type === "event_score").current).toBe(40);
    const { results } = (await aAgent.get(`${events}/${oa._id}/results`)).body.data;
    expect(results).toMatchObject([{ email: s.email, score: 95, highest: 95, attempts: 1 }]);
  });
});

describe("the milestone beside a student's name", () => {
  it("is the approved one everywhere, and never gives away the predicted one", async () => {
    const earned = await student({ questions: 300, peak: 1700 }); // predicted M2, approved M1
    const hopeful = await student({ questions: 300, peak: 1700 }); // predicted M2, nothing approved
    await MilestoneAward.create({ userId: earned._id, level: 1 });
    const agent = await loginAs(app, earned);
    const byName = (rows) => Object.fromEntries(rows.map((r) => [r.username, r.milestone]));
    const expected = { [earned.username]: 1, [hopeful.username]: 0 };

    const login = await request(app).post("/api/v1/auth/login").send({ email: earned.email, password: "correct-horse-battery" });
    expect(login.body.data.user.milestone).toBe(1);
    expect((await agent.get("/api/v1/auth/current-user")).body.data.milestone).toBe(1);
    expect((await (await loginAs(app, hopeful)).get("/api/v1/auth/current-user")).body.data.milestone).toBe(0);

    const room = await Room.create({ name: "R", createdBy: earned._id });
    await RoomMember.create([{ roomId: room._id, userId: earned._id, role: "admin" }, { roomId: room._id, userId: hopeful._id }]);
    const detail = (await agent.get(`/api/v1/rooms/${room._id}`)).body.data;
    expect(byName(detail.members)).toEqual(expected);
    for (const metric of ["totalQuestions", "contestPoints"]) {
      const board = (await agent.get(`/api/v1/leaderboard/rooms/${room._id}/leaderboard?metric=${metric}`)).body.data;
      expect(byName(board)).toEqual(expected);
    }
    expect(byName((await agent.get("/api/v1/leaderboard/pod")).body.data.entries)).toEqual(expected);
  });
});
