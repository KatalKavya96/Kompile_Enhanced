import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));
process.env.LEADERBOARD_CACHE_MS = "0";

const { default: app } = await import("../../src/app.js");
const { PlatformProfile } = await import("../../src/models/user.models.js");
const { MilestoneAward } = await import("../../src/models/milestone.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("rankings"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

let n = 0;
async function ranked({ questions = 0, peak = null, rating = null, verified = true, year = 2027, role = "student", profileHandle } = {}) {
  n += 1;
  const handle = `lc${n}`;
  const user = await createUser({
    role,
    education: { graduationYear: year },
    connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: verified }],
  });
  await PlatformProfile.create({
    userId: user._id, platform: "leetcode", handle: profileHandle ?? handle, syncStatus: "success",
    peakRating: peak, stats: { totalQuestions: questions, contestRating: rating },
  });
  return user;
}

const get = async (agent, qs = "") => (await agent.get(`/api/v1/leaderboard/pod${qs}`)).body;

describe("pod leaderboards", () => {
  it("needs a signed-in, onboarded user", async () => {
    expect((await request(app).get("/api/v1/leaderboard/pod")).status).toBe(401);
    const fresh = await loginAs(app, await createUser({ onboardingCompletedAt: null }));
    expect((await fresh.get("/api/v1/leaderboard/pod")).status).toBe(403);
  });

  it("lists everyone with an account, by milestone and then questions", async () => {
    const admin = await ranked({ questions: 10, role: "admin", verified: false });
    await MilestoneAward.create({ userId: admin._id, level: 1 });
    const unverified = await ranked({ questions: 900, verified: false });
    const viewer = await ranked({ questions: 200 });
    const stale = await ranked({ questions: 800, profileHandle: "someone_else" }); // another handle's stats: counts as 0
    const fresh = await createUser({ onboardingCompletedAt: null });
    await createUser({ isEmailVerified: false }); // never confirmed, so not an account yet
    const agent = await loginAs(app, viewer);
    const { data } = await get(agent);
    expect(data.entries.map((e) => [e.username, e.rank, e.questions, e.verified])).toEqual([
      [admin.username, 1, 10, false], // a milestone counts whatever happens to the account later
      [viewer.username, 2, 200, true],
      [unverified.username, 3, 900, false], // shown, but nobody has proven the 900
      ...[[stale.username, 3, 0, true], [fresh.username, 3, 0, false]].sort((a, b) => a[0].localeCompare(b[0])),
    ]);
    expect(data.me).toMatchObject({ username: viewer.username, rank: 2 });
    expect((await agent.get(`/api/v1/milestones/user/${unverified.username}`)).body.data.batchRank).toMatchObject({ rank: 3 });
  });

  it("combines the milestone buttons with the other filters", async () => {
    const a = await ranked({ questions: 300, peak: 1700 });
    const b = await ranked({ questions: 260, verified: false });
    const c = await ranked({ questions: 160, year: 2028 });
    for (const u of [a, b, c]) await MilestoneAward.create({ userId: u._id, level: 1 });
    await ranked({ questions: 500 });
    const agent = await loginAs(app, a);
    const names = async (qs) => (await get(agent, qs)).data.entries.map((e) => e.username);

    expect(await names("?level=1")).toEqual([a.username, c.username, b.username]); // b isn't verified
    expect(await names("?level=1&minQuestions=250")).toEqual([a.username, b.username]);
    expect(await names("?level=1&verified=false")).toEqual([b.username]);
    expect(await names("?level=1&minPeak=1600")).toEqual([a.username]);
    expect(await names("?level=5")).toEqual([]);
    // The buttons count people under the other filters, whichever button is on.
    expect((await get(agent, "?level=1&minQuestions=250")).data.counts).toEqual({ all: 3, byLevel: { 0: 1, 1: 2 } });
  });

  it("keeps room boards to verified students", async () => {
    const [viewer, unverified, admin] = [
      await ranked({ questions: 50 }), await ranked({ questions: 900, verified: false }), await ranked({ questions: 999, role: "admin" }),
    ];
    const roomId = new mongoose.Types.ObjectId();
    await RoomMember.insertMany([viewer, unverified, admin].map((u) => ({ roomId, userId: u._id })));
    const agent = await loginAs(app, viewer);
    const res = await agent.get(`/api/v1/leaderboard/rooms/${roomId}/leaderboard`);
    expect(res.body.data.map((e) => e.username)).toEqual([viewer.username]);
  });

  it("filters by batch and by milestone, and shows the milestone badge", async () => {
    const m1 = await ranked({ questions: 200, year: 2027 });
    const m2 = await ranked({ questions: 300, year: 2028 });
    await ranked({ questions: 50, year: 2027 });
    await MilestoneAward.create({ userId: m1._id, level: 1 });
    await MilestoneAward.create({ userId: m2._id, level: 1 });
    await MilestoneAward.create({ userId: m2._id, level: 2 });
    const agent = await loginAs(app, m1);

    expect((await get(agent, "?year=2027")).data.total).toBe(2);
    const level1 = await get(agent, "?level=1");
    expect(level1.data.entries.map((e) => e.username)).toEqual([m1.username]);
    const board = await get(agent, "?metric=milestone");
    expect(board.data.entries[0]).toMatchObject({ username: m2.username, milestone: 2, badge: { level: 2, name: "Milestone 2" } });
  });

  it("puts the same batch rank on a profile as the leaderboard, for signed-in viewers only", async () => {
    const top = await ranked({ questions: 50 });
    await MilestoneAward.create({ userId: top._id, level: 1 });
    const tied = [await ranked({ questions: 200 }), await ranked({ questions: 200 })];
    const last = await ranked({ questions: 10 });
    await ranked({ questions: 900, year: 2028 });
    const noBatch = await ranked({ questions: 1, year: undefined });
    await noBatch.updateOne({ $unset: { "education.graduationYear": 1 } });
    const agent = await loginAs(app, last);
    const rankOf = async (user, viewer = agent) => (await viewer.get(`/api/v1/milestones/user/${user.username}`)).body.data.batchRank;

    const { data } = await get(agent, "?year=2027");
    expect(data.entries).toHaveLength(4);
    for (const e of data.entries) expect(await rankOf(e)).toEqual({ rank: e.rank, total: 4 });
    expect((await rankOf(tied[0])).rank).toBe(2);
    expect((await rankOf(last)).rank).toBe(4);
    expect(await rankOf(noBatch)).toBeNull();
    expect(await rankOf(top, request(app))).toBeUndefined();
    const fresh = await loginAs(app, await createUser({ onboardingCompletedAt: null }));
    expect(await rankOf(top, fresh)).toBeUndefined();
  });

  it("tags LCC admins, and nobody can tag themselves", async () => {
    const admin = await ranked({ questions: 10, role: "admin" });
    const student = await ranked({ questions: 20 });
    const agent = await loginAs(app, student);
    await agent.put("/api/v1/users/update-basic-info").send({ lccAdmin: true, role: "admin", bio: "hi" });
    const tags = (await get(agent)).data.entries.map((e) => [e.username, e.lccAdmin]);
    expect(tags).toEqual([[student.username, false], [admin.username, true]]);
    const profile = async (u) => (await agent.get(`/api/v1/users/profile/${u.username}`)).body.data.user;
    expect(await profile(admin)).toMatchObject({ lccAdmin: true });
    expect(await profile(admin)).not.toHaveProperty("email");
    expect(await profile(student)).toMatchObject({ lccAdmin: false });
  });

  it("paginates and keeps the viewer's own rank on every page", async () => {
    const users = [];
    for (let i = 0; i < 7; i += 1) users.push(await ranked({ questions: 100 + i }));
    const agent = await loginAs(app, users[0]); // lowest score
    const page2 = await get(agent, "?limit=3&page=2");
    expect(page2.data.entries.map((e) => e.rank)).toEqual([4, 5, 6]);
    expect(page2.data.me.rank).toBe(7);
  });

  it("rejects bad parameters", async () => {
    const agent = await loginAs(app, await ranked());
    for (const qs of ["?metric=$gt", "?metric=hacks", "?limit=1000", "?page=0", "?year=abc", "?verified=maybe", "?minPeak=x"]) {
      expect((await agent.get(`/api/v1/leaderboard/pod${qs}`)).status).toBe(400);
    }
  });

  it("never exposes emails", async () => {
    const agent = await loginAs(app, await ranked({ questions: 10 }));
    expect(JSON.stringify(await get(agent))).not.toMatch(/@nst\.rishihood/);
  });
});
