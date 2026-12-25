import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 3),
}));

const { default: app } = await import("../../src/app.js");
const { User } = await import("../../src/models/user.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { runPhase1Migration } = await import("../../src/migrations/2026-12-phase1-onboarding.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import(
  "../helpers.js"
);

beforeAll(() => connectTestDb("onboarding"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const year = new Date().getFullYear();
const newStudent = (overrides = {}) => createUser({ onboardingCompletedAt: null, ...overrides });

describe("onboarding gate", () => {
  it.each([
    ["get", "/api/v1/sheets"],
    ["get", "/api/v1/rooms/mine"],
    ["get", "/api/v1/companies"],
    ["get", "/api/v1/leaderboard/leaderboard"],
    ["post", "/api/v1/platforms/sync/all"],
    ["put", "/api/v1/users/update-basic-info"],
  ])("blocks %s %s until onboarding is done", async (method, path) => {
    const agent = await loginAs(app, await newStudent());
    const res = await agent[method](path);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ONBOARDING_REQUIRED");
  });

  it("still lets the student load their own account", async () => {
    const agent = await loginAs(app, await newStudent());
    const res = await agent.get("/api/v1/auth/current-user");
    expect(res.status).toBe(200);
    expect(res.body.data.onboardingComplete).toBe(false);
    expect(res.body.data.forgotPasswordToken).toBeUndefined();
  });

  it("does not block admins", async () => {
    const agent = await loginAs(app, await newStudent({ role: "admin" }));
    expect((await agent.get("/api/v1/sheets")).status).toBe(200);
  });
});

describe("completing onboarding", () => {
  it.each([
    [{ leetcodeUsername: "valid_name" }, /Batch is required/],
    [{ graduationYear: year + 20, leetcodeUsername: "valid_name" }, /between/],
    [{ graduationYear: "abc", leetcodeUsername: "valid_name" }, /between/],
    [{ graduationYear: year + 1 }, /LeetCode username is required/],
    [{ graduationYear: year + 1, leetcodeUsername: "   " }, /LeetCode username is required/],
    [{ graduationYear: year + 1, leetcodeUsername: "bad name!" }, /valid leetcode/],
    [{ graduationYear: year + 1, leetcodeUsername: { a: 1 } }, /must be a string/],
  ])("rejects %j", async (body, message) => {
    const user = await newStudent();
    const agent = await loginAs(app, user);
    const res = await agent.patch("/api/v1/users/me/onboarding").send(body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect((await User.findById(user._id)).onboardingCompletedAt).toBeNull();
  });

  it("saves year and handles, unlocks the app and writes audit rows", async () => {
    const user = await newStudent();
    const agent = await loginAs(app, user);
    const res = await agent
      .patch("/api/v1/users/me/onboarding")
      .send({ graduationYear: year + 2, leetcodeUsername: " Kavya_96 ", codeforcesUsername: "" });
    expect(res.status).toBe(200);
    expect(res.body.data.user.onboardingComplete).toBe(true);

    const fresh = await User.findById(user._id);
    expect(fresh.education.graduationYear).toBe(year + 2);
    expect(fresh.connectedPlatforms.map((p) => [p.platform, p.username])).toEqual([
      ["leetcode", "Kavya_96"],
    ]);
    expect((await agent.get("/api/v1/sheets")).status).toBe(200);

    const rows = await AuditLog.find({ targetId: user._id }).lean();
    expect(rows.map((r) => r.action).sort()).toEqual(["handle.change", "onboarding.complete"]);
    const handleRow = rows.find((r) => r.action === "handle.change");
    expect(handleRow.actorId.toString()).toBe(user._id.toString());
    expect(handleRow.after).toEqual({ platform: "leetcode", handle: "Kavya_96" });
  });

  it("refuses a LeetCode account another student already verified, ignoring case", async () => {
    await createUser({ connectedPlatforms: [{ platform: "leetcode", username: "TopCoder", isVerified: true }] });
    const agent = await loginAs(app, await newStudent());
    const res = await agent
      .patch("/api/v1/users/me/onboarding")
      .send({ graduationYear: year + 1, leetcodeUsername: "topcoder" });
    expect(res.status).toBe(409);
  });

  it("treats regex characters in a handle literally", async () => {
    await createUser({ connectedPlatforms: [{ platform: "codeforces", username: "abc" }] });
    const agent = await loginAs(app, await newStudent());
    const res = await agent
      .patch("/api/v1/users/me/onboarding")
      .send({ graduationYear: year + 1, leetcodeUsername: "me", codeforcesUsername: "a.c" });
    expect(res.status).toBe(200);
  });
});

describe("profile updates after onboarding", () => {
  it("logs a LeetCode username change and marks it unverified", async () => {
    const user = await createUser({
      connectedPlatforms: [{ platform: "leetcode", username: "old_name", isVerified: true }],
    });
    const agent = await loginAs(app, user);
    const res = await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "new_name" });
    expect(res.status).toBe(200);
    const fresh = await User.findById(user._id);
    expect(fresh.connectedPlatforms[0].username).toBe("new_name");
    expect(fresh.connectedPlatforms[0].isVerified).toBe(false);
    const row = await AuditLog.findOne({ action: "handle.change", targetId: user._id }).lean();
    expect(row.before).toEqual({ platform: "leetcode", handle: "old_name" });
    expect(row.after).toEqual({ platform: "leetcode", handle: "new_name" });
  });

  it("can't remove the LeetCode username or take someone else's", async () => {
    await createUser({ connectedPlatforms: [{ platform: "leetcode", username: "taken", isVerified: true }] });
    const user = await createUser({ connectedPlatforms: [{ platform: "leetcode", username: "mine" }] });
    const agent = await loginAs(app, user);
    expect((await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "" })).status).toBe(400);
    expect((await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "TAKEN" })).status).toBe(409);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("rejects non-text profile fields", async () => {
    const agent = await loginAs(app, await createUser());
    const res = await agent.put("/api/v1/users/update-basic-info").send({ bio: { long: "x" } });
    expect(res.status).toBe(422);
  });
});

describe("public profile privacy", () => {
  const privateKeys = ["email", "role", "authProvider", "googleId", "isEmailVerified", "onboardingCompletedAt"];

  it.each(["/api/v1/users/profile/", "/api/v1/users/get-basic-info/"])(
    "%s hides private fields from visitors and other students",
    async (prefix) => {
      const owner = await createUser({ bio: "hi" });
      const visitor = await request(app).get(prefix + owner.username);
      const other = await (await loginAs(app, await createUser())).get(prefix + owner.username);
      for (const res of [visitor, other]) {
        expect(res.status).toBe(200);
        expect(res.body.data.user.username).toBe(owner.username);
        expect(res.body.data.user.bio).toBe("hi");
        for (const key of privateKeys) expect(res.body.data.user[key]).toBeUndefined();
      }
    },
  );

  it("shows the owner and admins the full record", async () => {
    const owner = await createUser();
    const admin = await createUser({ role: "admin" });
    for (const viewer of [owner, admin]) {
      const res = await (await loginAs(app, viewer)).get(`/api/v1/users/profile/${owner.username}`);
      expect(res.body.data.user.email).toBe(owner.email);
      expect(res.body.data.user.password).toBeUndefined();
    }
  });
});

describe("audit log", () => {
  it("records admin contest syncs", async () => {
    const admin = await createUser({ role: "admin" });
    const agent = await loginAs(app, admin);
    expect((await agent.post("/api/v1/events/contests/sync")).status).toBe(200);
    const row = await AuditLog.findOne({ action: "contests.sync" }).lean();
    expect(row.actorId.toString()).toBe(admin._id.toString());
    expect(row.after).toEqual({ upserted: 3 });
  });

  it("is append-only", async () => {
    const row = await AuditLog.create({ action: "x", targetType: "user" });
    await expect(AuditLog.updateOne({ _id: row._id }, { action: "y" })).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/);
    row.action = "y";
    await expect(row.save()).rejects.toThrow(/append-only/);
    expect(await AuditLog.countDocuments({ action: "x" })).toBe(1);
  });
});

describe("phase 1 migration", () => {
  it("marks only students who already have a year and a LeetCode username", async () => {
    const ready = await newStudent({
      education: { graduationYear: year + 1 },
      connectedPlatforms: [{ platform: "leetcode", username: "ready" }],
    });
    const noHandle = await newStudent({ education: { graduationYear: year + 1 } });
    const db = User.db.db;

    const dry = await runPhase1Migration(db);
    expect(dry).toMatchObject({ toMarkOnboarded: 1, willBeAskedOnNextLogin: 1, applied: false });
    expect((await User.findById(ready._id)).onboardingCompletedAt).toBeNull();

    await runPhase1Migration(db, { apply: true });
    expect((await User.findById(ready._id)).onboardingCompletedAt).toBeInstanceOf(Date);
    expect((await User.findById(noHandle._id)).onboardingCompletedAt).toBeNull();
    expect((await runPhase1Migration(db)).toMarkOnboarded).toBe(0);
  });
});

describe("session tokens", () => {
  it("are sent only as httpOnly cookies, never in the login body", async () => {
    const user = await createUser();
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "correct-horse-battery" });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.body.data.refreshToken).toBeUndefined();
    expect(res.body.data.user.onboardingComplete).toBe(true);
    const cookies = res.headers["set-cookie"].join(";");
    expect(cookies).toMatch(/accessToken=.*HttpOnly/i);
  });
});
