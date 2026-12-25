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
const { HandleClaim } = await import("../../src/models/handleClaim.models.js");
const { MilestoneAward, MilestoneSubmission } = await import("../../src/models/milestone.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("admin_console"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const withLc = (handle, verified = false, extra = {}) =>
  createUser({ connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: verified }], ...extra });
const adminAgent = async () => loginAs(app, await createUser({ role: "admin" }));

describe("admin console API", () => {
  it.each(["/overview", "/students", "/audit"])("GET %s is admin-only and never cached", async (path) => {
    expect((await request(app).get(`/api/v1/admin${path}`)).status).toBe(401);
    const student = await loginAs(app, await createUser());
    expect((await student.get(`/api/v1/admin${path}`)).status).toBe(403);
    const res = await (await adminAgent()).get(`/api/v1/admin${path}`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("overview counts students, verification, reviews and awards", async () => {
    const a = await withLc("a1", true);
    await withLc("b1", false);
    await createUser({ onboardingCompletedAt: null });
    await MilestoneAward.create({ userId: a._id, level: 1 });
    await MilestoneSubmission.create({ userId: a._id, level: 2 });
    const { data } = (await (await adminAgent()).get("/api/v1/admin/overview")).body;
    expect(data).toMatchObject({ students: 3, onboarded: 2, verified: 1, pendingReviews: 1, awardsByLevel: [{ level: 1, count: 1 }] });
  });

  it("lists students with stats, search, filters and pagination", async () => {
    const a = await withLc("Alpha_LC", true, { fullname: "Asha Rao", education: { graduationYear: 2027 } });
    await PlatformProfile.create({ userId: a._id, platform: "leetcode", handle: "Alpha_LC", peakRating: 1750, stats: { totalQuestions: 320 } });
    await MilestoneAward.create({ userId: a._id, level: 1 });
    for (let i = 0; i < 4; i += 1) await withLc(`other${i}`);
    const agent = await adminAgent();

    const all = (await agent.get("/api/v1/admin/students?limit=2")).body.data;
    expect(all.total).toBe(5);
    expect(all.students).toHaveLength(2);

    const found = (await agent.get("/api/v1/admin/students?q=alpha_")).body.data.students;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ fullname: "Asha Rao", graduationYear: 2027, leetcode: { handle: "Alpha_LC", verified: true }, totalQuestions: 320, peakRating: 1750, actual: 1 });

    expect((await agent.get("/api/v1/admin/students?verified=true")).body.data.total).toBe(1);
    expect((await agent.get("/api/v1/admin/students?verified=false")).body.data.total).toBe(4);
    expect((await agent.get("/api/v1/admin/students?year=2027")).body.data.total).toBe(1);
    // Regex characters are treated literally.
    expect((await agent.get("/api/v1/admin/students?q=.*")).body.data.total).toBe(0);
  });

  it("student detail includes the milestone evaluation and audit trail", async () => {
    const s = await withLc("detail1", true);
    await AuditLog.create({ action: "handle.change", targetType: "user", targetId: s._id });
    const { data } = (await (await adminAgent()).get(`/api/v1/admin/students/${s._id}`)).body;
    expect(data.user.username).toBe(s.username);
    expect(data.evaluation.levels.length).toBeGreaterThan(0);
    expect(data.audit).toHaveLength(1);
    expect(data.user.password).toBeUndefined();
  });

  it("admin can change a locked LeetCode handle only with a reason; verification resets", async () => {
    const s = await withLc("locked1", true);
    await HandleClaim.create({ platform: "leetcode", handleKey: "locked1", handle: "locked1", userId: s._id });
    await MilestoneAward.create({ userId: s._id, level: 1 });
    const agent = await adminAgent();
    const url = `/api/v1/admin/students/${s._id}/leetcode`;

    expect((await agent.put(url).send({ handle: "newone" })).status).toBe(400);
    await withLc("takenone", true);
    expect((await agent.put(url).send({ handle: "TakenOne", reason: "Student typo" })).status).toBe(409);
    const ok = await agent.put(url).send({ handle: "newone", reason: "Student typo at onboarding" });
    expect(ok.status).toBe(200);

    const entry = (await User.findById(s._id)).connectedPlatforms.find((p) => p.platform === "leetcode");
    expect(entry).toMatchObject({ username: "newone", isVerified: false });
    expect(await HandleClaim.countDocuments({ userId: s._id })).toBe(0);
    const row = await AuditLog.findOne({ action: "handle.admin_change" }).lean();
    expect(row.after).toMatchObject({ handle: "newone", reason: "Student typo at onboarding" });
    expect(await MilestoneAward.countDocuments({ userId: s._id })).toBe(1);
  });

  it("audit log pages newest first and filters by action prefix", async () => {
    const base = Date.now();
    // Raw insert so each row keeps its own timestamp.
    await AuditLog.collection.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        action: i % 2 ? "milestone.award" : "handle.change",
        targetType: "user",
        actorType: "system",
        at: new Date(base - i * 1000),
      })),
    );
    const agent = await adminAgent();
    const first = (await agent.get("/api/v1/admin/audit?limit=2")).body.data;
    expect(first.entries).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = (await agent.get(`/api/v1/admin/audit?limit=2&before=${encodeURIComponent(first.nextCursor)}`)).body.data;
    expect(new Date(second.entries[0].at) < new Date(first.entries[1].at)).toBe(true);
    const milestones = (await agent.get("/api/v1/admin/audit?action=milestone")).body.data.entries;
    expect(milestones).toHaveLength(2);
    expect((await agent.get("/api/v1/admin/audit?action=$where")).body.data.entries.length).toBeGreaterThan(0);
  });
});
