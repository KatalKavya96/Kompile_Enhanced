// The switch that limits the site to the uploaded student list. The first test
// covers every route, including ones added later.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../../src/services/contestEvent.service.js", () => ({ fetchAndStoreContests: vi.fn(async () => 0) }));
process.env.LEADERBOARD_CACHE_MS = "0";
process.env.SHARED_CACHE_MS = "60000"; // as on the live site: a change must still count at once

const routers = [];
const { use } = express.application;
express.application.use = function (path, ...handlers) {
  if (typeof path === "string") routers.push(...handlers.filter((h) => h.stack).map((router) => ({ path, router })));
  return use.call(this, path, ...handlers);
};
const { default: app } = await import("../../src/app.js");
express.application.use = use;

const { findOrCreateGoogleUser } = await import("../../src/config/passport.js");
const { User, PlatformProfile } = await import("../../src/models/user.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { clearListAccess, mayUseSite, setListOnly } = await import("../../src/services/listAccess.service.js");
const { loadRows } = await import("../../src/services/rankings.service.js");
const { studentsNeedingHelp } = await import("../../src/services/needsHelp.service.js");
const { runNightlyProfileSync } = await import("../../src/jobs/profileSync.job.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("list-access"));
beforeEach(async () => {
  await resetDb();
  clearListAccess();
});
afterAll(() => disconnectTestDb());

const API = "/api/v1";
const allRoutes = routers.flatMap(({ path, router }) =>
  router.stack.filter((layer) => layer.route).flatMap(({ route }) =>
    Object.keys(route.methods).map((method) => [method, `${path}${route.path === "/" ? "" : route.path}`.replace(/:\w+/g, "64b000000000000000000001")])));
const listed = async (extra) => {
  const user = await createUser(extra);
  await RosterEntry.create({ email: user.email });
  return user;
};
const refused = (res) => res.status === 403 && res.body.code === "NOT_ON_LIST";

describe("someone who isn't on the list", () => {
  it("is refused by every route that needs a sign-in, even with a page already open", async () => {
    await listed();
    const outsider = await createUser();
    const agent = await loginAs(app, outsider);
    expect((await agent.get(`${API}/leaderboard/pod`)).status).toBe(200);
    await setListOnly(true);

    let checked = 0;
    for (const [method, path] of allRoutes) {
      if ((await request(app)[method](path)).status !== 401) continue; // open to visitors
      if (/\/(logout|current-user|refresh-token)$/.test(path)) continue;
      expect([method, path, refused(await agent[method](path))]).toEqual([method, path, true]);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(50);
    expect((await agent.get(`${API}/auth/current-user`)).body.data).toMatchObject({ email: outsider.email, notOnList: true });
    // Renewing the session doesn't open anything either.
    expect((await agent.post(`${API}/auth/refresh-token`)).status).toBe(200);
    expect(refused(await agent.get(`${API}/milestones/me`))).toBe(true);
    expect((await agent.post(`${API}/auth/logout`)).status).toBe(200);
  });

  it("is refused after signing in again, by password or with Google", async () => {
    await listed();
    await setListOnly(true);
    const agent = request.agent(app);
    const { email } = await createUser();
    const login = await agent.post(`${API}/auth/login`).send({ email, password: "correct-horse-battery" });
    expect(login.body.data.user.notOnList).toBe(true);
    expect(refused(await agent.get(`${API}/milestones/me/home`))).toBe(true);
    expect(refused(await agent.patch(`${API}/users/me/onboarding`).send({ graduationYear: 2028, leetcodeUsername: "abc" }))).toBe(true);

    const google = await findOrCreateGoogleUser({ id: "g-123456", displayName: "Senior", emails: [{ value: "senior@nst.rishihood.edu.in", verified: true }] });
    const token = await google.generateAccessToken();
    expect(refused(await request(app).get(`${API}/milestones/me`).set("Authorization", `Bearer ${token}`))).toBe(true);
  });

  it("sees a public profile only as a visitor does", async () => {
    const owner = await listed({ username: "owner" });
    const agent = await loginAs(app, await createUser());
    await setListOnly(true);
    const { data } = (await agent.get(`${API}/milestones/user/${owner.username}`)).body;
    expect(data).not.toHaveProperty("averages");
    expect(data).not.toHaveProperty("batchRank");
  });

  it("isn't on the leaderboard, in Needs help or in the nightly sync, and loses nothing", async () => {
    const platforms = (username) => ({ connectedPlatforms: [{ platform: "leetcode", username, isVerified: false }] });
    const inside = await listed(platforms("in_lc"));
    const outside = await createUser(platforms("out_lc"));
    await PlatformProfile.create([inside, outside].map((u) => ({ userId: u._id, platform: "leetcode", handle: u.connectedPlatforms[0].username, syncStatus: "success", lastSyncedAt: new Date() })));
    const before = await User.findById(outside._id).lean();
    const seen = async () => ({
      board: (await loadRows()).map((r) => r.username).sort(),
      help: (await studentsNeedingHelp()).students.map((s) => s.email).sort(),
      synced: (await runNightlyProfileSync({ pauseMs: 0 })).students,
    });
    const both = { board: [inside.username, outside.username].sort(), help: [inside.email, outside.email].sort(), synced: 2 };
    expect(await seen()).toEqual(both);
    await setListOnly(true);
    expect(await seen()).toEqual({ board: [inside.username], help: [inside.email], synced: 1 });
    expect(await User.findById(outside._id).lean()).toEqual(before);
    await setListOnly(false);
    expect(await seen()).toEqual(both);
  });
});

describe("the switch", () => {
  it("is off until an admin turns it on, and keeps listed students and admins in", async () => {
    const admin = await loginAs(app, await createUser({ role: "admin" })); // not on the list
    const student = await loginAs(app, await listed());
    const outsider = await createUser({ fullname: "Out Sider", education: { graduationYear: 2027 } });
    const other = await loginAs(app, outsider);
    const before = (await admin.get(`${API}/admin/access`)).body.data;
    expect(before).toMatchObject({ on: false, listed: 1, unlisted: [{ name: "Out Sider", email: outsider.email, graduationYear: 2027 }] });
    expect((await other.get(`${API}/milestones/me`)).status).toBe(200);

    expect((await admin.put(`${API}/admin/access`).send({ on: true })).body.data).toMatchObject({ on: true });
    expect(refused(await other.get(`${API}/milestones/me`))).toBe(true);
    expect((await student.get(`${API}/milestones/me`)).status).toBe(200);
    expect((await admin.get(`${API}/milestones/me`)).status).toBe(200);
    expect((await admin.get(`${API}/auth/current-user`)).body.data.notOnList).toBe(false);

    // One click in Admin lets them in at once, and removing them shuts them out again.
    await admin.put(`${API}/admin/roster`).send({ students: [{ email: outsider.email, name: "Out Sider" }] });
    expect((await other.get(`${API}/milestones/me`)).status).toBe(200);
    await admin.delete(`${API}/admin/roster/${outsider.email}`);
    expect(refused(await other.get(`${API}/milestones/me`))).toBe(true);

    await admin.put(`${API}/admin/access`).send({ on: false });
    expect((await other.get(`${API}/milestones/me`)).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: "access.list_only" })).toBe(2);
  });

  it("can't be changed by a student or with a wrong value", async () => {
    const student = await loginAs(app, await listed());
    expect((await student.get(`${API}/admin/access`)).status).toBe(403);
    expect((await student.put(`${API}/admin/access`).send({ on: false })).status).toBe(403);
    const admin = await loginAs(app, await createUser({ role: "admin" }));
    expect((await admin.put(`${API}/admin/access`).send({ on: "yes" })).status).toBe(400);
  });

  it("never locks the batch out with an empty or a bad list", async () => {
    const admin = await loginAs(app, await createUser({ role: "admin" }));
    const user = await listed();
    const student = await loginAs(app, user);
    await RosterEntry.deleteMany({});
    expect((await admin.put(`${API}/admin/access`).send({ on: true })).status).toBe(409);

    await RosterEntry.create({ email: user.email });
    await admin.put(`${API}/admin/access`).send({ on: true });
    // A file of personal emails is refused row by row and takes nobody off the list.
    await admin.put(`${API}/admin/roster`).send({ students: [{ email: "someone@gmail.com" }, { email: "" }] });
    expect((await student.get(`${API}/milestones/me`)).status).toBe(200);

    await RosterEntry.deleteMany({}); // emptied in the database itself
    clearListAccess();
    expect(await mayUseSite({ role: "student", email: "anyone@nst.rishihood.edu.in" })).toBe(true);
  });
});
