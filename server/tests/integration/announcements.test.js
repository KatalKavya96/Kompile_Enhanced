import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

process.env.SHARED_CACHE_MS = "60000"; // on, as in production, to check that a change clears it
const { default: app } = await import("../../src/app.js");
const { Announcement } = await import("../../src/models/announcement.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

const API = "/api/v1/announcements";
const ADMIN = "/api/v1/admin/announcements";
let admin;
let student;

beforeAll(() => connectTestDb("announcements"));
beforeEach(async () => {
  await resetDb();
  admin = await loginAs(app, await createUser({ role: "admin" }));
  student = await loginAs(app, await createUser());
});
afterEach(async () => {
  vi.useRealTimers();
  for (const { _id } of (await admin.get(ADMIN)).body.data.announcements) await admin.delete(`${ADMIN}/${_id}`);
});
afterAll(() => disconnectTestDb());

const texts = async (agent = student) => (await agent.get(API)).body.data.announcements.map((a) => a.text);
const post = (body) => admin.post(ADMIN).send(body);

describe("announcements", () => {
  it("reach every student at once, newest first, and follow edits and removal", async () => {
    expect(await texts()).toEqual([]);
    expect((await post({ text: "  OA 3 is on Saturday  " })).status).toBe(201);
    await post({ text: "Bring your ID" });
    expect(await texts()).toEqual(["Bring your ID", "OA 3 is on Saturday"]);

    const { _id } = (await admin.get(ADMIN)).body.data.announcements[1];
    expect((await admin.patch(`${ADMIN}/${_id}`).send({ text: "OA 3 is on Sunday" })).status).toBe(200);
    expect(await texts()).toEqual(["Bring your ID", "OA 3 is on Sunday"]);
    expect((await admin.delete(`${ADMIN}/${_id}`)).status).toBe(200);
    expect(await texts()).toEqual(["Bring your ID"]);
    expect((await admin.delete(`${ADMIN}/${_id}`)).status).toBe(404);

    const actions = (await AuditLog.find({ targetId: _id }).sort({ at: 1 }).lean()).map((a) => a.action);
    expect(actions).toEqual(["announcement.create", "announcement.update", "announcement.delete"]);
  });

  it("can only be posted, edited, removed or listed in full by an admin", async () => {
    await post({ text: "Hello" });
    const { _id } = (await admin.get(ADMIN)).body.data.announcements[0];
    expect((await student.get(ADMIN)).status).toBe(403);
    expect((await student.post(ADMIN).send({ text: "Fake" })).status).toBe(403);
    expect((await student.patch(`${ADMIN}/${_id}`).send({ text: "Fake" })).status).toBe(403);
    expect((await student.delete(`${ADMIN}/${_id}`)).status).toBe(403);
    expect((await request(app).post(ADMIN).send({ text: "Fake" })).status).toBe(401);
    expect((await request(app).get(API)).status).toBe(401);
    expect(await texts()).toEqual(["Hello"]);
  });

  it("disappear for students after the last day ends in India", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date() });
    const lastDay = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    expect((await post({ text: "Ends today", lastDay })).status).toBe(201);
    const midnight = new Date(`${lastDay}T24:00:00+05:30`).getTime();
    // Asked directly, because a sign-in would have expired by then.
    const { listLiveAnnouncements } = await import("../../src/controllers/announcement.controller.js");
    const liveAt = async (time) => {
      vi.setSystemTime(time);
      return new Promise((resolve, reject) => {
        const res = { status: () => res, json: (body) => resolve(body.data.announcements.length) };
        listLiveAnnouncements({}, res, reject);
      });
    };
    expect(await liveAt(midnight - 1000)).toBe(1);
    expect(await liveAt(midnight)).toBe(0);
  });

  it("keeps ended ones on the admin list, marked as not live", async () => {
    const author = await createUser({ role: "admin" });
    await Announcement.create({ text: "Old", lastDay: "2020-01-01", createdBy: author._id });
    await post({ text: "New" });
    expect(await texts()).toEqual(["New"]);
    const all = (await admin.get(ADMIN)).body.data.announcements;
    expect(all.map((a) => [a.text, a.live])).toEqual([["New", true], ["Old", false]]);
  });

  it.each([
    [{}], [{ text: "   " }], [{ text: ["a"] }], [{ text: "a".repeat(501) }],
    [{ text: "a", lastDay: "2020-01-01" }], [{ text: "a", lastDay: "2027-02-31" }], [{ text: "a", lastDay: 5 }], [{ text: "a", lastDay: "soon" }],
  ])("refuses %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(await texts()).toEqual([]);
  });

  it("stores HTML as the text it is and refuses a bad id", async () => {
    const text = "<img src=x onerror=alert(1)> & <b>hi</b>";
    await post({ text });
    expect(await texts()).toEqual([text]);
    expect((await admin.patch(`${ADMIN}/nope`).send({ text: "a" })).status).toBe(400);
  });
});
