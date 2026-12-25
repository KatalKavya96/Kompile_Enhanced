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
const { PlatformProfile } = await import("../../src/models/user.models.js");
const { ContestEvent } = await import("../../src/models/contestEvent.models.js");
const { Resource } = await import("../../src/models/resource.models.js");
const { Room } = await import("../../src/models/room.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("phase6"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

describe("contest calendar", () => {
  const at = (d) => new Date(d);
  beforeEach(async () => {
    let id = 1;
    const ev = (resource, start) => ({ externalId: String(id++), event: `${resource} round`, resource, href: `https://${resource}/c`, start: at(start), end: at(start) });
    await ContestEvent.insertMany([
      ev("leetcode.com", "2026-12-10T02:30:00Z"),
      ev("codeforces.com", "2026-12-11T14:35:00Z"),
      ev("codechef.com", "2026-12-12T14:30:00Z"),
      ev("atcoder.jp", "2026-12-13T12:00:00Z"),
    ]);
  });
  const get = (qs) => request(app).get(`/api/v1/events/contests?start=2026-12-01&end=2026-12-31${qs}`);

  it("filters by platform", async () => {
    const res = await get("&platforms=leetcode,codeforces");
    expect(res.status).toBe(200);
    expect(res.body.data.map((e) => e.resource)).toEqual(["leetcode.com", "codeforces.com"]);
    expect((await get("")).body.data).toHaveLength(4);
  });

  it("rejects bad dates, huge ranges and unknown platforms", async () => {
    expect((await request(app).get("/api/v1/events/contests?start=banana")).status).toBe(400);
    expect((await request(app).get("/api/v1/events/contests?start=2026-01-01&end=2026-12-31")).status).toBe(400);
    expect((await request(app).get("/api/v1/events/contests?start=2026-12-31&end=2026-12-01")).status).toBe(400);
    expect((await get("&platforms=evil.com")).status).toBe(400);
  });
});

describe("resources", () => {
  const body = { category: "newton-oa", title: "Newton OA set 1", url: "https://drive.google.com/x", tags: ["Arrays", "arrays", "DP"], level: 1 };

  it("students can read, only admins can write, and every change is audited", async () => {
    const student = await loginAs(app, await createUser());
    const admin = await loginAs(app, await createUser({ role: "admin" }));
    expect((await request(app).get("/api/v1/resources")).status).toBe(401);
    expect((await student.post("/api/v1/resources").send(body)).status).toBe(403);

    const created = await admin.post("/api/v1/resources").send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.resource.tags).toEqual(["arrays", "dp"]);
    const id = created.body.data.resource._id;

    const list = await student.get("/api/v1/resources?category=newton-oa");
    expect(list.body.data.resources).toHaveLength(1);
    expect((await student.get("/api/v1/resources?category=secret")).status).toBe(400);

    expect((await student.delete(`/api/v1/resources/${id}`)).status).toBe(403);
    expect((await admin.put(`/api/v1/resources/${id}`).send({ ...body, title: "Renamed" })).status).toBe(200);
    expect((await admin.delete(`/api/v1/resources/${id}`)).status).toBe(200);
    expect(await Resource.countDocuments()).toBe(0);
    const actions = (await AuditLog.find().lean()).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["resource.create", "resource.update", "resource.delete"]));
  });

  it("refuses javascript: links and missing titles", async () => {
    const admin = await loginAs(app, await createUser({ role: "admin" }));
    expect((await admin.post("/api/v1/resources").send({ ...body, url: "javascript:alert(document.cookie)" })).status).toBe(400);
    expect((await admin.post("/api/v1/resources").send({ ...body, title: "" })).status).toBe(400);
    expect((await admin.post("/api/v1/resources").send({ ...body, category: "anything" })).status).toBe(400);
  });
});

describe("room leaderboards use verified accounts", () => {
  it("ranks verified members only on their own handle's stats", async () => {
    const mk = async (handle, verified, questions) => {
      const u = await createUser({ connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: verified }] });
      await PlatformProfile.create({ userId: u._id, platform: "leetcode", handle, syncStatus: "success", stats: { totalQuestions: questions } });
      return u;
    };
    const a = await mk("ver_a", true, 300);
    const b = await mk("unver_b", false, 900);
    const c = await mk("ver_c", true, 100);
    const room = await Room.create({ name: "Pod room", createdBy: a._id });
    await RoomMember.insertMany([a, b, c].map((u) => ({ roomId: room._id, userId: u._id })));
    const res = await (await loginAs(app, a)).get(`/api/v1/leaderboard/rooms/${room._id}/leaderboard?metric=totalQuestions`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => [r.username, r.value])).toEqual([[a.username, 300], [c.username, 100]]);
  });
});
