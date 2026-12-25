import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/services/leetcode.service.js", async (orig) => ({
  ...(await orig()),
  fetchRecentLeetcodeAccepted: vi.fn(async () => []),
}));

const { default: app } = await import("../../src/app.js");
const { fetchRecentLeetcodeAccepted } = await import("../../src/services/leetcode.service.js");
const { syncPlatform } = await import("../../src/services/profileSync.service.js");
const { assignments, requiredKeys } = await import("../../src/config/assignments.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("assignments"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const API = "/api/v1/assignments";
const LC = "lc-contiguous-array";
const PORTAL = "nst-9q60kmqfqffk"; // in DSA Space 6
const student = (isVerified = true, extra = {}) =>
  createUser({ connectedPlatforms: [{ platform: "leetcode", username: "Asha_LC", isVerified }], ...extra });
const load = async (agent) => (await agent.get(API)).body.data;
const states = (data, key) => data.assignments.flatMap((a) => a.problems.filter((p) => p.key === key).map((p) => [a.slug, p.completed, p.verified]));

describe("assignment list", () => {
  it("matches the tracker's counts and puts every problem in one assignment only", () => {
    expect(Object.fromEntries(assignments.map((a) => [a.slug, a.problems.length]))).toEqual({
      "dsa-space-1": 5, "mock-oa-1": 6, "dsa-space-2": 4, "dsa-space-3": 6, "dsa-space-4": 2, "dsa-space-5": 3,
      "dsa-space-6": 6, "juspay-oa-set": 10, "juspay-hackathon-set": 3, advanced: 3,
    });
    const keys = assignments.flatMap((a) => a.problems.map((p) => p.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(assignments.find((a) => a.slug === "juspay-oa-set").note).toContain("The other 11");
    expect(requiredKeys.size).toBe(45); // 32 in the tracker + 24 on the portal - 11 in both
  });

  it("shows the mock and the portal sets on the Juspay OA tab", () => {
    const juspay = assignments.filter((a) => a.section === "juspay-oa");
    expect(juspay.map((a) => a.slug)).toEqual(["mock-oa-1", "juspay-oa-set", "juspay-hackathon-set"]);
  });

  it("sends every type, including the ones that are still empty", async () => {
    const { types, assignments: sent } = await load(await loginAs(app, await student()));
    expect(types.map((t) => t.label)).toEqual(["DSA Space", "Practice OA", "Juspay OA", "Contests", "Advanced"]);
    expect(types.filter((t) => !sent.some((a) => a.section === t.id)).map((t) => t.id)).toEqual(["practice-oa", "contest"]);
  });

  it("puts problems asked in a Juspay OA first", () => {
    for (const { problems } of assignments) {
      const order = problems.map((p) => ["direct", "variation", "practice"].indexOf(p.priority));
      expect(order).toEqual([...order].sort());
    }
  });
});

describe("assignment progress", () => {
  it("needs a signed-in, onboarded student", async () => {
    expect((await request(app).get(API)).status).toBe(401);
    const agent = await loginAs(app, await createUser({ onboardingCompletedAt: null }));
    expect((await agent.get(API)).status).toBe(403);
  });

  it("lets a student tick and untick a portal problem, as self-reported", async () => {
    const agent = await loginAs(app, await student());
    const res = await agent.put(`${API}/problems/${PORTAL}`).send({ completed: true });
    expect(res.body.data).toEqual({ completed: true, verified: false });
    const data = await load(agent);
    expect(states(data, PORTAL)).toEqual([["dsa-space-6", true, false]]);
    expect(data.summary.all).toEqual({ done: 1, verified: 0, total: 45 });
    await agent.put(`${API}/problems/${PORTAL}`).send({ completed: false });
    expect((await load(agent)).summary.all.done).toBe(0);
  });

  it("rejects unknown problems and bad values", async () => {
    const agent = await loginAs(app, await student());
    expect((await agent.put(`${API}/problems/lc-two-sum`).send({ completed: true })).status).toBe(404);
    expect((await agent.put(`${API}/problems/${LC}`).send({ completed: "yes" })).status).toBe(400);
  });

  it("confirms LeetCode solves, upgrades a self-reported one and keeps it confirmed", async () => {
    const agent = await loginAs(app, await student());
    await agent.put(`${API}/problems/${LC}`).send({ completed: true });
    fetchRecentLeetcodeAccepted.mockResolvedValueOnce([
      { id: "1", titleSlug: "contiguous-array", timestamp: "1766600000" },
      { id: "2", titleSlug: "two-sum", timestamp: "1766600000" },
    ]);
    const check = await agent.post(`${API}/check`);
    expect(check.body.data).toEqual({ confirmed: 1 });
    expect(fetchRecentLeetcodeAccepted).toHaveBeenCalledWith("Asha_LC", 20);
    for (const completed of [false, true]) {
      const res = await agent.put(`${API}/problems/${LC}`).send({ completed });
      expect(res.body.data).toEqual({ completed: true, verified: true });
    }
  });

  it("doesn't check an unverified account", async () => {
    const agent = await loginAs(app, await student(false));
    expect((await agent.post(`${API}/check`)).status).toBe(403);
  });

  it.each([[true, 1], [false, 0]])("a profile sync with verified=%s confirms %i", async (isVerified, verified) => {
    const user = await student(isVerified);
    await syncPlatform({
      userId: user._id, platform: "leetcode", username: "asha_lc", fetchRaw: async () => ({}),
      transform: () => ({ peakRating: null, stats: { totalQuestions: 1 }, recentAcSubmissions: [{ id: "1", titleSlug: "contiguous-array", solvedAt: new Date() }] }),
    });
    const agent = await loginAs(app, user);
    expect((await load(agent)).summary.all.verified).toBe(verified);
  });

  it("gives admins a report with the furthest behind first, and nobody else", async () => {
    const ahead = await student(true, { fullname: "Ahead" });
    await createUser({ fullname: "Behind" });
    const agent = await loginAs(app, ahead);
    await agent.put(`${API}/problems/${PORTAL}`).send({ completed: true });
    expect((await agent.get("/api/v1/admin/assignments")).status).toBe(403);
    const admin = await loginAs(app, await createUser({ role: "admin" }));
    const { students } = (await admin.get("/api/v1/admin/assignments")).body.data;
    expect(students.map((s) => [s.name, s.all.done, s.direct.done])).toEqual([["Behind", 0, 0], ["Ahead", 1, 1]]);
    expect(students[1].assignments["dsa-space-6"]).toEqual({ done: 1, verified: 0, total: 6 });
  });
});
