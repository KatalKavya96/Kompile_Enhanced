// Marks belong to the student and the admins. This walks every address the API
// has, so a new one that gives marks away fails here without anyone listing it.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));

const { default: app } = await import("../../src/app.js");
const { User } = await import("../../src/models/user.models.js");
const { EventScore, MilestoneAward, MilestoneEvent } = await import("../../src/models/milestone.models.js");
const { RosterEntry } = await import("../../src/models/roster.models.js");
const { clearRankingsCache } = await import("../../src/services/rankings.service.js");
const { getMilestoneLevels } = await import("../../src/services/milestone.service.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

const MOUNTS = [
  "healthcheck", "auth", "users", "platforms", "sheets", "rooms", "leaderboard", "companies", "events",
  "milestones", "admin/milestones", "admin", "resources", "assignments", "announcements",
].map((name) => `/api/v1/${name}`);

// Every { method, path } the app answers, such as GET /api/v1/milestones/user/:username.
function allRoutes() {
  const routes = [];
  for (const layer of app.router.stack.filter((l) => l.handle.stack)) {
    const mount = MOUNTS.find((path) => layer.match(path) && layer.path === path);
    if (!mount) throw new Error("app.js has a router that isn't in MOUNTS: add its address above");
    for (const { route } of layer.handle.stack.filter((l) => l.route)) {
      for (const method of Object.keys(route.methods)) routes.push({ method, path: mount + route.path });
    }
  }
  return routes;
}
const isAdminRoute = ({ path }) => path.startsWith("/api/v1/admin");

// Marks nothing else in a response could look like.
const MARKS = /61\.73|88\.41|97\.29|93\.57/;

let owner, classmate, contest;

beforeAll(() => connectTestDb("score-privacy"));
beforeEach(async () => {
  clearRankingsCache();
  await resetDb();
  await getMilestoneLevels();
  owner = await createUser();
  classmate = await createUser();
  await RosterEntry.create({ email: owner.email, fullname: "Owner", enrollmentNo: "9999010001" });
  await MilestoneAward.create({ userId: owner._id, level: 1 });
  const give = async (event, score, attendance) => {
    const { _id, level, kind } = await MilestoneEvent.create({ maxScore: 100, heldAt: new Date("2026-12-01"), ...event });
    await EventScore.create({ eventId: _id, userId: owner._id, level, kind, score, percent: score, attendance });
    return _id;
  };
  contest = await give({ level: 1, kind: "contest", title: "Contest 1" }, 61.73, "present");
  await give({ level: 1, kind: "contest", title: "Contest 2" }, 97.29, "home");
  await give({ level: 2, kind: "mock", title: "AI mock" }, 88.41, "present");
  await give({ kind: "oa", title: "Mock OA 1" }, 93.57, "home");
});
afterAll(() => disconnectTestDb());

// The address with the owner's details in it, and again as a query.
function aimedAtOwner(path) {
  const id = String(owner._id);
  const filled = path
    .replace(":username", owner.username)
    .replace(":eventId", String(contest))
    .replace(":platform", "leetcode")
    .replace(/:\w+/g, id);
  return `${filled}?${new URLSearchParams({ userId: id, id, username: owner.username, email: owner.email })}`;
}

async function whereMarksShow(client) {
  const found = [];
  for (const { path } of allRoutes().filter((r) => r.method === "get")) {
    const res = await client.get(aimedAtOwner(path)).redirects(0);
    if (MARKS.test(res.text ?? "")) found.push(path);
  }
  return found;
}

describe("a student's marks", () => {
  it("reach only the student and admins, at any address", async () => {
    expect(await whereMarksShow(request(app))).toEqual([]);
    expect(await whereMarksShow(await loginAs(app, classmate))).toEqual([]);

    // The same walk does find them for the people allowed to see them.
    expect(await whereMarksShow(await loginAs(app, owner))).toEqual(
      expect.arrayContaining(["/api/v1/milestones/me", "/api/v1/milestones/me/scores", "/api/v1/milestones/user/:username"]),
    );
    expect(await whereMarksShow(await loginAs(app, await createUser({ role: "admin" })))).toEqual(
      expect.arrayContaining(["/api/v1/milestones/user/:username", "/api/v1/admin/students/:id", "/api/v1/admin/milestones/events/:eventId/results"]),
    );
  });

  it("leave a classmate with only the milestone, its awards, the batch rank and averages", async () => {
    const path = `/api/v1/milestones/user/${owner.username}`;
    const visitor = (await request(app).get(path)).body.data;
    const seen = (await (await loginAs(app, classmate)).get(path)).body.data;
    expect(Object.keys(visitor).sort()).toEqual(["actual", "awards", "badge"]);
    expect(Object.keys(seen).sort()).toEqual(["actual", "averages", "awards", "badge", "batchRank"]);
  });

  it("show a classmate an average only when it is made of two or more, and never its parts", async () => {
    const path = `/api/v1/milestones/user/${owner.username}`;
    const agent = await loginAs(app, classmate);
    const averages = async (client) => (await client.get(path)).body.data.averages;

    // One contest counts (the other was at home) and there is one mock.
    const before = await averages(agent);
    expect(before.map((m) => m.averages)).toEqual([[], [], [], [], []]);

    const retest = await MilestoneEvent.create({ level: 1, kind: "contest", title: "Contest 3", maxScore: 100, heldAt: new Date() });
    await EventScore.create({ eventId: retest._id, userId: owner._id, level: 1, kind: "contest", score: 80, percent: 80, attendance: "present" });
    const after = await averages(agent);
    expect(after.map((m) => m.averages)).toEqual([[{ kind: "contest", average: 71 }], [], [], [], []]); // 70.865
    expect(Object.keys(after[0]).sort()).toEqual(["averages", "level", "name"]);

    expect(await averages(request(app))).toBeUndefined();
    expect(await averages(await loginAs(app, await createUser({ onboardingCompletedAt: null })))).toBeUndefined();
  });
});

describe("every admin address", () => {
  it("refuses visitors and students, whatever the method", async () => {
    const agent = await loginAs(app, classmate);
    const routes = allRoutes().filter(isAdminRoute);
    expect(routes.length).toBeGreaterThan(20);
    for (const { method, path } of routes) {
      const address = aimedAtOwner(path);
      const name = `${method} ${path}`;
      expect([name, (await request(app)[method](address).send({})).status]).toEqual([name, 401]);
      expect([name, (await agent[method](address).send({ role: "admin" })).status]).toEqual([name, 403]);
    }
  });
});

describe("pretending to be someone else from a terminal", () => {
  const mine = () => "/api/v1/milestones/me/scores";

  it("a made-up or edited token is refused", async () => {
    const claims = { _id: String(owner._id), role: "admin", sv: 0 };
    const unsigned = [{ alg: "none", typ: "JWT" }, claims].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".") + ".";
    for (const token of [unsigned, jwt.sign(claims, "a-guess"), "nonsense"]) {
      expect((await request(app).get(mine()).set("Authorization", `Bearer ${token}`)).status).toBe(401);
      expect((await request(app).get(mine()).set("Cookie", `accessToken=${token}`)).status).toBe(401);
    }
  });

  it("headers and profile edits don't change who a student is", async () => {
    const agent = await loginAs(app, classmate);
    const res = await agent.get(mine()).set({ "X-User-Id": String(owner._id), "X-Role": "admin", "X-Original-URL": "/api/v1/admin/students" });
    expect(res.status).toBe(200);
    expect(res.text).not.toMatch(MARKS);

    await agent.patch("/api/v1/users/me/onboarding").send({ role: "admin", email: owner.email, _id: String(owner._id) });
    expect(await User.findById(classmate._id).lean()).toMatchObject({ role: "student", email: classmate.email });
    expect((await agent.get("/api/v1/admin/students")).status).toBe(403);
  });
});
