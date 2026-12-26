// What someone can do by calling the API directly, from the browser console or
// a script. The first test covers every route, including ones added later: a new
// route must need a sign-in, or be named here as open.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));
vi.mock("../../src/services/leetcode.service.js", () => ({
  fetchLeetcodeOwnershipProfile: vi.fn(),
  fetchLeetcodeRawData: vi.fn(async () => { throw new Error("offline"); }),
  fetchRecentLeetcodeAccepted: vi.fn(async () => []),
}));
process.env.WRITE_RATE_LIMIT = "20";
process.env.LEADERBOARD_CACHE_MS = "0";

// Express doesn't keep the address a router was mounted at, so note it here.
const routers = [];
const { use } = express.application;
express.application.use = function (path, ...handlers) {
  if (typeof path === "string") routers.push(...handlers.filter((h) => h.stack).map((router) => ({ path, router })));
  return use.call(this, path, ...handlers);
};
const { default: app } = await import("../../src/app.js");
express.application.use = use;

const { User, PlatformProfile } = await import("../../src/models/user.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { HandleClaim } = await import("../../src/models/handleClaim.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const leetcode = await import("../../src/services/leetcode.service.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("access");
  await HandleClaim.init();
});
beforeEach(async () => {
  await resetDb();
  vi.clearAllMocks();
});
afterAll(() => disconnectTestDb());

const allRoutes = routers.flatMap(({ path, router }) =>
  router.stack.filter((layer) => layer.route).flatMap(({ route }) =>
    Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${path}${route.path === "/" ? "" : route.path}`)));

const OPEN = [
  "GET /api/v1/healthcheck",
  "GET /api/v1/healthcheck/ready",
  "GET /api/v1/healthcheck/nightly",
  "POST /api/v1/auth/register",
  "POST /api/v1/auth/login",
  "GET /api/v1/auth/verify-email/:verificationToken",
  "POST /api/v1/auth/refresh-token", // answers 401 without its own cookie
  "POST /api/v1/auth/resend-email-verification",
  "GET /api/v1/auth/providers",
  "GET /api/v1/auth/google",
  "GET /api/v1/auth/google/callback",
  "POST /api/v1/auth/forgot-password",
  "POST /api/v1/auth/reset-password/:resetToken",
  // Public profiles and the calendar visitors see
  "GET /api/v1/users/profile/:username",
  "GET /api/v1/users/get-basic-info/:username",
  "GET /api/v1/platforms/stats/:username",
  "GET /api/v1/platforms/:platform/:username",
  "GET /api/v1/milestones/user/:username",
  "GET /api/v1/milestones/levels",
  "GET /api/v1/events/contests",
  "GET /api/v1/events/contests/today",
];
const ADMIN_ONLY = allRoutes.filter((r) => r.includes(" /api/v1/admin")).concat(
  "POST /api/v1/events/contests/sync",
  "POST /api/v1/resources",
  "PUT /api/v1/resources/:id",
  "DELETE /api/v1/resources/:id",
);

const call = (agent, route, body) => {
  const [method, path] = route.split(" ");
  const address = path
    .replace(":username", "victim")
    .replace(":platform", "leetcode")
    .replace(/:\w+/g, "64b000000000000000000001");
  const req = agent[method.toLowerCase()](address);
  return method === "GET" ? req : req.send(body ?? {});
};
const withLeetcode = (username, isVerified = false, extra = {}) =>
  createUser({ connectedPlatforms: [{ platform: "leetcode", username, isVerified }], ...extra });

describe("every route", () => {
  it("is found by this test", () => {
    expect(routers.length).toBeGreaterThan(10);
    expect(allRoutes).toEqual(expect.arrayContaining([...OPEN, ...ADMIN_ONLY]));
  });

  it("is real for each address the live-site check tries", async () => {
    const { PRIVATE_ADDRESSES } = await import("../../../scripts/site-watch.mjs");
    const closed = allRoutes.filter((r) => !OPEN.includes(r));
    expect(closed).toEqual(expect.arrayContaining(PRIVATE_ADDRESSES.map((address) => `GET /api/v1${address}`)));
  });

  it.each(allRoutes.filter((r) => !OPEN.includes(r)))("%s needs a sign-in", async (route) => {
    expect((await call(request(app), route)).status).toBe(401);
  });

  it("for admins refuses a student", async () => {
    const agent = await loginAs(app, await createUser());
    for (const route of ADMIN_ONLY) expect([route, (await call(agent, route)).status]).toEqual([route, 403]);
  });

  it("gives a classmate no private details, and can't be used to change them or your own standing", async () => {
    const victim = await withLeetcode("victim_lc", true, { username: "victim", email: "private.address@nst.rishihood.edu.in", googleId: "GOOGLE-ID-1" });
    await RosterEntry.create({ email: victim.email, enrollmentNo: "9999010001" });
    const me = await withLeetcode("mine");
    const agent = await loginAs(app, me);
    const before = await User.findById(victim._id).lean();
    // Everything a student might hope the server copies onto an account.
    const wishes = {
      _id: String(victim._id), userId: String(victim._id), username: "victim", email: victim.email, role: "admin", lccAdmin: true,
      isVerified: true, connectedPlatforms: [{ platform: "leetcode", username: "mine", isVerified: true }],
      stats: { totalQuestions: 9999 }, milestone: 5, level: 5, score: 100, completed: true, done: true, name: "x",
    };
    // Signing out would end the test early; asking for a reset link is open to anyone and only sends an email.
    const skipped = ["/logout", "/verify/leetcode", "/forgot-password"];
    for (const route of allRoutes.filter((r) => !skipped.some((s) => r.includes(s)))) {
      const { text = "" } = await call(agent, route, wishes);
      for (const secret of [victim.email, "9999010001", "GOOGLE-ID-1"]) expect([route, text.includes(secret)]).toEqual([route, false]);
    }
    const { stats: _s, updatedAt: _u, ...after } = await User.findById(victim._id).lean();
    const { stats, updatedAt, ...original } = before;
    expect(after).toEqual(original);
    const mine = await User.findById(me._id).lean();
    expect(mine).toMatchObject({ role: "student", username: me.username, email: me.email });
    expect(mine.connectedPlatforms[0].isVerified).toBe(false);
    expect(mine.stats.totalQuestions).toBe(0);
  });
});

describe("typing in someone else's LeetCode username", () => {
  const verifyAs = async (agent, handle) => {
    const { code } = (await agent.post("/api/v1/platforms/verify/leetcode/start")).body.data;
    leetcode.fetchLeetcodeOwnershipProfile.mockResolvedValue({ username: handle, aboutMe: code, realName: "" });
    return agent.post("/api/v1/platforms/verify/leetcode/check");
  };

  it("doesn't keep the real owner out, and is undone when they verify", async () => {
    const squatter = await withLeetcode("Real_Owner");
    await PlatformProfile.create({ userId: squatter._id, platform: "leetcode", handle: "Real_Owner", syncStatus: "success", stats: { totalQuestions: 700 } });
    const owner = await loginAs(app, await createUser({ onboardingCompletedAt: null }));
    const joined = await owner.patch("/api/v1/users/me/onboarding").send({ graduationYear: new Date().getFullYear() + 1, leetcodeUsername: "real_owner" });
    expect(joined.status).toBe(200);
    expect((await verifyAs(owner, "real_owner")).status).toBe(200);

    const after = await User.findById(squatter._id).lean();
    expect(after.connectedPlatforms).toEqual([]);
    expect(after.stats.totalQuestions).toBe(0);
    expect(await PlatformProfile.countDocuments({ userId: squatter._id })).toBe(0);
    expect(await AuditLog.countDocuments({ action: "handle.release", targetId: squatter._id })).toBe(1);

    const back = await (await loginAs(app, squatter)).put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "real_owner" });
    expect(back.status).toBe(409);
  });

  it("leaves students with other usernames alone", async () => {
    const bystander = await withLeetcode("real_owner2");
    expect((await verifyAs(await loginAs(app, await withLeetcode("real_owner")), "real_owner")).status).toBe(200);
    expect((await User.findById(bystander._id).lean()).connectedPlatforms).toHaveLength(1);
  });
});

describe("running a request in a loop", () => {
  it("opening your own LeetCode numbers never calls LeetCode", async () => {
    const agent = await loginAs(app, await withLeetcode("nobody"));
    for (let i = 0; i < 5; i += 1) expect((await agent.get("/api/v1/platforms/leetcode")).status).toBe(404);
    expect(leetcode.fetchLeetcodeRawData).not.toHaveBeenCalled();
  });

  it("can't fill the database with profile changes or rooms, and slows only that student", async () => {
    const agent = await loginAs(app, await withLeetcode("a0"));
    const statuses = [];
    for (let i = 1; i <= 15; i += 1) statuses.push((await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: `a${i}` })).status);
    for (let i = 1; i <= 6; i += 1) statuses.push((await agent.post("/api/v1/rooms").send({ name: `Room ${i}` })).status);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
    expect(statuses.at(-1)).toBe(429);
    const other = await loginAs(app, await createUser());
    expect((await other.post("/api/v1/rooms").send({ name: "Mine" })).status).toBe(201);
  });
});

describe("names on the leaderboard", () => {
  it.each([["a reversing character", "\u202Eevil"], ["only a hidden character", "\u200B"], ["false", false], ["null", null]])(
    "refuses %s", async (_, firstName) => {
      const agent = await loginAs(app, await createUser());
      expect((await agent.put("/api/v1/users/update-basic-info").send({ firstName })).status).toBe(422);
    });

  it.each(["José", "काव्या", "O'Brien-Smith"])("accepts %s", async (firstName) => {
    const agent = await loginAs(app, await createUser());
    const res = await agent.put("/api/v1/users/update-basic-info").send({ firstName, lastName: "" });
    expect(res.body.data.user.fullname).toBe(firstName);
  });
});
