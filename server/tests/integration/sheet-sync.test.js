import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const { default: app } = await import("../../src/app.js");
const { EventScore, HeldScore } = await import("../../src/models/milestone.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
const LINK = `https://docs.google.com/spreadsheets/d/${"x".repeat(44)}/edit?gid=7#gid=7`;
const BASE = "/api/v1/admin/milestones";
const HEADERS = ["Enrollment No", "M1 C1 Attendance", "M1 C1 Score (/100)"];

// Google, as far as the site can tell. Each test sets what the sheet holds.
let google;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
beforeAll(() => connectTestDb("sheet-sync"));
beforeEach(async () => {
  await resetDb();
  google = { values: [HEADERS], scope: SCOPE, refuse: null, calls: [] };
  vi.stubGlobal("fetch", async (url, options) => {
    google.calls.push({ url: String(url), options });
    if (url.startsWith("https://oauth2.googleapis.com/")) return json({ access_token: "a-token", scope: google.scope });
    if (google.refuse) return json(...google.refuse);
    return json(url.includes("/values/") ? { values: google.values } : { properties: { title: "Marks" }, sheets: [{ properties: { sheetId: 3, title: "Old" } }, { properties: { sheetId: 7, title: "Kavya's tab" } }] });
  });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => disconnectTestDb());

async function setUp() {
  const agent = await loginAs(app, await createUser({ role: "admin" }));
  const { body } = await agent.post(`${BASE}/events`).send({ level: 1, kind: "contest", title: "M1 contest 1", heldAt: "2026-12-01", maxScore: 100 });
  return { agent, eventId: body.data.event._id };
}
const start = async (agent) => new URL((await agent.post(`${BASE}/sheet/start`).send({ link: LINK })).body.data.url).searchParams;
async function preview(agent) {
  const state = (await start(agent)).get("state");
  return agent.post(`${BASE}/sheet/preview`).send({ state, code: "a-code" });
}

describe("syncing marks from a Google Sheet", () => {
  it("shows every change without saving, and saves only what was shown", async () => {
    const { agent, eventId } = await setUp();
    const joined = await createUser();
    const later = "later@nst.rishihood.edu.in";
    const extra = await createUser();
    await RosterEntry.create([
      { email: joined.email, fullname: "Asha Rao", enrollmentNo: "9999010001" },
      { email: later, fullname: "Dev Patel", enrollmentNo: "9999010002" },
      { email: extra.email, fullname: "Not In Sheet", enrollmentNo: "9999010003" },
    ]);
    await agent.post(`${BASE}/events/${eventId}/scores`).send({ scores: [{ email: joined.email, score: 70, attendance: "Class" }, { email: extra.email, score: 55 }] });
    google.values = [HEADERS, ["9999010001", "Present", "7"], ["9999010002", "Home", "80"], ["9999010009", "Present", "5"], ["9999010003", "Present", "500"]];

    const res = await preview(agent);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ title: "Marks", tab: "Kavya's tab" });
    const [column] = res.body.data.columns;
    expect(column.changes).toEqual([
      { email: joined.email, name: "Asha Rao", enrollmentNo: "9999010001", before: { score: 70, attendance: "present" }, score: 7, attendance: "present" },
      { email: later, name: "Dev Patel", enrollmentNo: "9999010002", before: null, score: 80, attendance: "home" },
    ]);
    expect(column).toMatchObject({ unchanged: 0, unknown: ["9999010009"], problems: [{ line: 5 }], missing: [{ name: "Not In Sheet", score: 55 }] });
    expect(await EventScore.findOne({ userId: joined._id }).lean()).toMatchObject({ score: 70 });
    expect(await HeldScore.countDocuments()).toBe(0);

    await agent.post(`${BASE}/events/${eventId}/scores`).send({ scores: column.changes });
    const [again] = (await preview(agent)).body.data.columns;
    expect(again).toMatchObject({ changes: [], unchanged: 2 });
    expect(await EventScore.findOne({ userId: extra._id }).lean()).toMatchObject({ score: 55 }); // never deleted
  });

  it("asks Google only to view sheets, and reads the tab in the link", async () => {
    const { agent } = await setUp();
    const asked = await start(agent);
    expect(asked.get("scope")).toBe(SCOPE);
    expect(asked.get("access_type")).toBe("online");
    expect((await agent.get(`${BASE}/sheet`)).body.data).toEqual({ link: LINK, available: true });
    await preview(agent);
    expect(google.calls.at(-1).url).toContain(encodeURIComponent("'Kavya''s tab'"));
    expect(google.calls.at(-1).options.headers.Authorization).toBe("Bearer a-token");
  });

  it("sends Google's answer to the admin page and leaves sign-in alone", async () => {
    const { agent } = await setUp();
    const state = (await start(agent)).get("state");
    const callback = "/api/v1/auth/google/callback";
    const back = await agent.get(callback).query({ state, code: "a-code" });
    expect(back.headers.location).toBe(`${process.env.CLIENT_URL}/workspace/admin?sheetState=${state}&sheetCode=a-code`);
    expect((await agent.get(callback).query({ state, error: "access_denied" })).headers.location).not.toContain("sheetCode");
    expect((await agent.get(callback).query({ state: "sheet-made-up", code: "x" })).headers.location).toContain("/login?error=");
  });

  it("takes a code only from the browser that asked, and only once", async () => {
    const { agent } = await setUp();
    const state = (await start(agent)).get("state");
    const send = (body) => agent.post(`${BASE}/sheet/preview`).send(body);
    expect((await send({ state: `sheet-${"0".repeat(48)}`, code: "a-code" })).status).toBe(400);
    expect((await send({ state, code: "a-code" })).status).toBe(400); // the wrong try used it up
    const next = (await start(agent)).get("state");
    expect((await send({ state: next, code: null })).body.message).toMatch(/choose Allow/);
    expect(google.calls).toHaveLength(0);
  });

  it("is closed to everyone but admins", async () => {
    const agent = await loginAs(app, await createUser());
    for (const [method, path] of [["get", "sheet"], ["post", "sheet/start"], ["post", "sheet/preview"]]) {
      expect((await agent[method](`${BASE}/${path}`)).status).toBe(403);
      expect((await request(app)[method](`${BASE}/${path}`)).status).toBe(401);
    }
  });

  it("says what to do when the sheet can't be read", async () => {
    const { agent } = await setUp();
    expect((await agent.post(`${BASE}/sheet/start`).send({ link: "https://example.com/sheet" })).status).toBe(400);
    google.refuse = [{ error: { details: [{ reason: "SERVICE_DISABLED" }] } }, 403];
    expect((await preview(agent)).body.message).toMatch(/Sheets API is off/);
    google.refuse = [{ error: {} }, 403];
    expect((await preview(agent)).body.message).toMatch(/can't open this sheet/);
    google.refuse = null;
    google.values = [["Name", "Marks"]];
    expect((await preview(agent)).body.message).toMatch(/Enrollment No/);
    google.scope = "email";
    expect((await preview(agent)).body.message).toMatch(/choose Allow/);
  });
});
