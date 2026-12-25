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
const { MilestoneAward, MilestoneSubmission, EventScore } = await import("../../src/models/milestone.models.js");
const { Room } = await import("../../src/models/room.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("milestones");
  await Promise.all([MilestoneAward.init(), MilestoneSubmission.init(), EventScore.init()]);
});
beforeEach(() => resetDb());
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
    expect((await sAgent.post("/api/v1/milestones/submit")).status).toBe(400);

    const eventId = await newtonEvent(aAgent);
    const scores = await aAgent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({
      scores: [{ email: s.email.toUpperCase(), score: 72 }, { email: "nobody@nst.rishihood.edu.in", score: 50 }, { username: s.username, score: 999 }],
    });
    expect(scores.body.data).toMatchObject({ saved: 1, unknown: ["nobody@nst.rishihood.edu.in"] });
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
    expect(me.levels[0].criteria.find((c) => c.type === "event_score").current).toBe(75);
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
