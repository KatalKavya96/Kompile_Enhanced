import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("ranks only verified students on their own handle's stats", async () => {
    const top = await ranked({ questions: 500 });
    await ranked({ questions: 900, verified: false }); // unverified: excluded
    await ranked({ questions: 800, profileHandle: "someone_else" }); // stale stats: counts as 0
    await ranked({ questions: 999, role: "admin" }); // admins aren't ranked
    const viewer = await ranked({ questions: 200 });
    const body = await get(await loginAs(app, viewer));
    expect(body.data.total).toBe(3);
    expect(body.data.entries.map((e) => [e.username, e.value])).toEqual([
      [top.username, 500], [viewer.username, 200], [expect.any(String), 0],
    ]);
    expect(body.data.me).toMatchObject({ username: viewer.username, rank: 2 });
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
    expect(board.data.entries[0]).toMatchObject({ username: m2.username, value: 2, badge: { level: 2, name: "Milestone 2" } });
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
    for (const qs of ["?metric=$gt", "?metric=hacks", "?limit=1000", "?page=0", "?year=abc"]) {
      expect((await agent.get(`/api/v1/leaderboard/pod${qs}`)).status).toBe(400);
    }
  });

  it("never exposes emails", async () => {
    const agent = await loginAs(app, await ranked({ questions: 10 }));
    expect(JSON.stringify(await get(agent))).not.toMatch(/@nst\.rishihood/);
  });
});
