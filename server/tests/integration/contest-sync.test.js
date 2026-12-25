import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const post = vi.hoisted(() => vi.fn());
vi.mock("axios", () => ({ default: { create: () => ({ post }), get: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const { ContestEvent } = await import("../../src/models/contestEvent.models.js");
const { fetchAndStoreContests } = await import("../../src/services/contestEvent.service.js");
const { connectTestDb, resetDb, disconnectTestDb } = await import("../helpers.js");

const unix = (iso) => Date.parse(iso) / 1000;
const weekly = { title: "Weekly Contest 482", titleSlug: "weekly-contest-482", startTime: unix("2026-12-27T02:30:00Z"), duration: 5400 };
const biweekly = { title: "Biweekly Contest 173", titleSlug: "biweekly-contest-173", startTime: unix("2026-12-26T14:30:00Z"), duration: 5400 };
const past = { title: "Weekly Contest 481", titleSlug: "weekly-contest-481", startTime: unix("2026-12-20T02:30:00Z"), duration: 5400 };
const answers = (topTwoContests, data) => post.mockResolvedValueOnce({ data: { data: { topTwoContests, pastContests: { data } } } });

beforeAll(() => connectTestDb("contest-sync"));
beforeEach(async () => { await resetDb(); post.mockReset(); });
afterEach(() => vi.useRealTimers());
afterAll(() => disconnectTestDb());

describe("contests from LeetCode", () => {
  it("saves announced and past contests without any key", async () => {
    answers([weekly, biweekly], [past]);
    expect(await fetchAndStoreContests()).toBe(3);
    const res = await request(app).get("/api/v1/events/contests?start=2026-12-01&end=2026-12-31&platforms=leetcode");
    expect(res.body.data.map((c) => c.event)).toEqual(["Weekly Contest 481", "Biweekly Contest 173", "Weekly Contest 482"]);
    expect(res.body.data[2]).toMatchObject({
      href: "https://leetcode.com/contest/weekly-contest-482/",
      start: "2026-12-27T02:30:00.000Z",
      end: "2026-12-27T04:00:00.000Z",
    });
  });

  it("corrects a contest LeetCode moved instead of adding it twice", async () => {
    answers([weekly], []);
    await fetchAndStoreContests();
    answers([{ ...weekly, startTime: weekly.startTime + 3600 }], []);
    await fetchAndStoreContests();
    const saved = await ContestEvent.find().lean();
    expect(saved).toHaveLength(1);
    expect(saved[0].start.toISOString()).toBe("2026-12-27T03:30:00.000Z");
  });

  it.each([
    ["is down", () => post.mockRejectedValueOnce(new Error("timeout"))],
    ["sends nothing useful", () => post.mockResolvedValueOnce({ data: { data: null } })],
  ])("keeps the last known contests when LeetCode %s", async (_, breaks) => {
    answers([weekly, biweekly], []);
    await fetchAndStoreContests();
    breaks();
    await expect(fetchAndStoreContests()).rejects.toThrow("LeetCode");
    expect(await ContestEvent.countDocuments()).toBe(2);
  });

  it("counts today by India's date", async () => {
    answers([weekly, biweekly], []);
    await fetchAndStoreContests();
    // 1 AM on Sunday 27 December in India is still Saturday on a UTC server.
    vi.useFakeTimers({ now: new Date("2026-12-26T19:30:00Z"), toFake: ["Date"] });
    const res = await request(app).get("/api/v1/events/contests/today");
    expect(res.body.data.map((c) => c.event)).toEqual(["Weekly Contest 482"]);
  });
});
