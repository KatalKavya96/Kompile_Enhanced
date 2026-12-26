import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));
vi.mock("../../src/services/leetcode.service.js", () => ({
  fetchLeetcodeOwnershipProfile: vi.fn(),
  fetchLeetcodeSubmissions: vi.fn(),
  fetchLeetcodeRawData: vi.fn(),
  fetchRecentLeetcodeAccepted: vi.fn(async () => []),
}));

const { default: app } = await import("../../src/app.js");
const { User, PlatformProfile } = await import("../../src/models/user.models.js");
const { HandleClaim } = await import("../../src/models/handleClaim.models.js");
const { JobLock, acquireJobLock } = await import("../../src/models/jobLock.models.js");
const { AuditLog } = await import("../../src/models/auditLog.models.js");
const leetcode = await import("../../src/services/leetcode.service.js");
const { syncPlatform, platformSyncers } = await import("../../src/services/profileSync.service.js");
const { catchUpMissedSync, runNightlyProfileSync } = await import("../../src/jobs/profileSync.job.js");
const { runPhase2Migration } = await import("../../src/migrations/2026-12-phase2-handle-claims.js");
const mongoose = (await import("mongoose")).default;
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import(
  "../helpers.js"
);

beforeAll(async () => {
  await connectTestDb("verification");
  await HandleClaim.init();
});
beforeEach(async () => {
  await resetDb();
  vi.clearAllMocks();
});
afterAll(() => disconnectTestDb());

const withLeetcode = (handle, extra = {}) =>
  createUser({ connectedPlatforms: [{ platform: "leetcode", username: handle }], ...extra });

// LeetCode profile whose ReadMe shows whatever codes we put on it.
const profileShowing = (username, aboutMe) => ({ username, aboutMe, realName: "" });

const rawProfile = ({ rating, history = [], badge = null }) => ({
  user: {
    username: "x",
    submitStats: { acSubmissionNum: [{ difficulty: "All", count: 10 }] },
    userCalendar: { totalActiveDays: 3, submissionCalendar: "{}" },
  },
  contest: { rating, attendedContestsCount: history.length, badge: badge && { name: badge } },
  contestHistory: history,
  recentSubmissions: [],
});

describe("LeetCode ownership verification", () => {
  it("verifies when the code is on the profile and records it", async () => {
    const user = await withLeetcode("alice_lc");
    const agent = await loginAs(app, user);

    const start = await agent.post("/api/v1/platforms/verify/leetcode/start");
    expect(start.status).toBe(200);
    const { code } = start.body.data;
    expect(code).toMatch(/^LCCDSA-[A-Z2-9]{8}$/);

    // Asking again within 30 minutes gives the same code.
    const again = await agent.post("/api/v1/platforms/verify/leetcode/start");
    expect(again.body.data.code).toBe(code);

    leetcode.fetchLeetcodeOwnershipProfile.mockResolvedValue(
      profileShowing("Alice_LC", `hi there ${code} :)`),
    );
    const check = await agent.post("/api/v1/platforms/verify/leetcode/check");
    expect(check.status).toBe(200);
    expect(check.body.data).toMatchObject({ verified: true, handle: "Alice_LC" });

    const saved = await User.findById(user._id).select("+leetcodeVerification");
    const entry = saved.connectedPlatforms.find((p) => p.platform === "leetcode");
    expect(entry.isVerified).toBe(true);
    expect(entry.verifiedAt).toBeInstanceOf(Date);
    expect(saved.leetcodeVerification?.code).toBeUndefined();
    expect(await HandleClaim.countDocuments({ handleKey: "alice_lc" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "handle.verify" })).toBe(1);
  });

  it("fails when the code is missing or only part of a longer word", async () => {
    const agent = await loginAs(app, await withLeetcode("bob"));
    const { code } = (await agent.post("/api/v1/platforms/verify/leetcode/start")).body.data;

    leetcode.fetchLeetcodeOwnershipProfile.mockResolvedValue(profileShowing("bob", "nothing here"));
    expect((await agent.post("/api/v1/platforms/verify/leetcode/check")).status).toBe(422);

    leetcode.fetchLeetcodeOwnershipProfile.mockResolvedValue(profileShowing("bob", `${code}X`));
    expect((await agent.post("/api/v1/platforms/verify/leetcode/check")).status).toBe(422);
    expect(await HandleClaim.countDocuments()).toBe(0);
  });

  it("requires starting first and rejects an expired code", async () => {
    const user = await withLeetcode("carol");
    const agent = await loginAs(app, user);
    expect((await agent.post("/api/v1/platforms/verify/leetcode/check")).status).toBe(400);

    await agent.post("/api/v1/platforms/verify/leetcode/start");
    await User.updateOne({ _id: user._id }, { $set: { "leetcodeVerification.expiresAt": new Date(Date.now() - 1000) } });
    expect((await agent.post("/api/v1/platforms/verify/leetcode/check")).status).toBe(410);
    expect(leetcode.fetchLeetcodeOwnershipProfile).not.toHaveBeenCalled();
  });

  it("never lets two students verify the same account, even at the same moment", async () => {
    // Two accounts that slipped past the onboarding check with one handle.
    const a = await withLeetcode("shared");
    const b = await withLeetcode("SHARED");
    const agentA = await loginAs(app, a);
    const agentB = await loginAs(app, b);
    const codeA = (await agentA.post("/api/v1/platforms/verify/leetcode/start")).body.data.code;
    const codeB = (await agentB.post("/api/v1/platforms/verify/leetcode/start")).body.data.code;
    leetcode.fetchLeetcodeOwnershipProfile.mockResolvedValue(profileShowing("shared", `${codeA} ${codeB}`));

    const results = await Promise.all([
      agentA.post("/api/v1/platforms/verify/leetcode/check"),
      agentB.post("/api/v1/platforms/verify/leetcode/check"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await HandleClaim.countDocuments({ handleKey: "shared" })).toBe(1);
  });

  it("frees the claim when the student changes handle, and blocks others while claimed", async () => {
    const owner = await withLeetcode("dave");
    await HandleClaim.create({ platform: "leetcode", handleKey: "dave", handle: "dave", userId: owner._id });
    await User.updateOne(
      { _id: owner._id, "connectedPlatforms.platform": "leetcode" },
      { $set: { "connectedPlatforms.$.isVerified": true } },
    );

    const other = await withLeetcode("eve");
    const otherAgent = await loginAs(app, other);
    const taken = await otherAgent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "DAVE" });
    expect(taken.status).toBe(409);

    const ownerAgent = await loginAs(app, owner);
    const moved = await ownerAgent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "dave2" });
    expect(moved.status).toBe(200);
    expect(await HandleClaim.countDocuments({ userId: owner._id })).toBe(0);
    const entry = (await User.findById(owner._id)).connectedPlatforms.find((p) => p.platform === "leetcode");
    expect(entry.isVerified).toBe(false);
  });

  it("does not expose the pending code on public profiles", async () => {
    const user = await withLeetcode("frank");
    const agent = await loginAs(app, user);
    await agent.post("/api/v1/platforms/verify/leetcode/start");
    const viewer = await loginAs(app, await createUser());
    const res = await viewer.get(`/api/v1/users/profile/${user.username}`);
    expect(JSON.stringify(res.body)).not.toMatch(/LCCDSA-/);
  });
});

describe("verifying with a submission", () => {
  const START = "/api/v1/platforms/verify/leetcode/submission/start";
  const CHECK = "/api/v1/platforms/verify/leetcode/submission/check";
  const inSeconds = (time) => String(Math.floor(new Date(time).getTime() / 1000));
  const submitted = (username, titleSlug, time = Date.now()) =>
    leetcode.fetchLeetcodeSubmissions.mockResolvedValue({ username, submissions: [{ titleSlug, timestamp: inSeconds(time) }] });
  const slugOf = (res) => res.body.data.problem.url.match(/problems\/(.+)\/$/)[1];
  const isVerified = async (user) => (await User.findById(user._id)).connectedPlatforms[0].isVerified;

  it("verifies once the student submits on the chosen problem", async () => {
    const user = await withLeetcode("ivy_lc");
    const agent = await loginAs(app, user);
    const start = await agent.post(START);
    const slug = slugOf(start);
    expect(start.body.data).toMatchObject({ verified: false, handle: "ivy_lc", resumed: false });

    leetcode.fetchLeetcodeSubmissions.mockResolvedValue({ username: "Ivy_LC", submissions: [] });
    const early = await agent.post(CHECK);
    expect([early.status, early.body.data.verified]).toEqual([200, false]);

    submitted("Ivy_LC", slug);
    const check = await agent.post(CHECK);
    expect(check.body.data).toEqual({ verified: true, handle: "Ivy_LC" });
    expect(await isVerified(user)).toBe(true);
    expect((await User.findById(user._id).select("+leetcodeSubmissionCheck")).leetcodeSubmissionCheck).toBeUndefined();
    expect(await HandleClaim.countDocuments({ handleKey: "ivy_lc" })).toBe(1);
    expect((await AuditLog.findOne({ action: "handle.verify" })).after.method).toBe("submission");
  });

  it("doesn't count another problem, or one submitted before the student started", async () => {
    const user = await withLeetcode("jay");
    const agent = await loginAs(app, user);
    const slug = slugOf(await agent.post(START));
    submitted("jay", "two-sum");
    expect((await agent.post(CHECK)).body.data.verified).toBe(false);
    submitted("jay", slug, Date.now() - 60_000);
    expect((await agent.post(CHECK)).body.data.verified).toBe(false);
    expect(await isVerified(user)).toBe(false);
  });

  it("keeps the same problem until time runs out, so nobody can pick a handy one", async () => {
    const agent = await loginAs(app, await withLeetcode("kim"));
    const slug = slugOf(await agent.post(START));
    for (let i = 0; i < 5; i += 1) {
      const again = await agent.post(START);
      expect([slugOf(again), again.body.data.resumed]).toEqual([slug, true]);
    }
  });

  it("stops after the time limit, but counts a submission that was made in time", async () => {
    const user = await withLeetcode("lee");
    const agent = await loginAs(app, user);
    expect((await agent.post(CHECK)).status).toBe(400);
    const slug = slugOf(await agent.post(START));
    const minutesAgo = (n) => new Date(Date.now() - n * 60_000);
    await User.updateOne({ _id: user._id }, { $set: {
      "leetcodeSubmissionCheck.startedAt": minutesAgo(15), "leetcodeSubmissionCheck.expiresAt": minutesAgo(5),
    } });
    submitted("lee", slug, minutesAgo(1));
    expect((await agent.post(CHECK)).status).toBe(410);
    submitted("lee", slug, minutesAgo(6));
    expect((await agent.post(CHECK)).body.data.verified).toBe(true);
  });

  it("doesn't carry over to a new username, and never gives one account to two students", async () => {
    const user = await withLeetcode("max");
    const agent = await loginAs(app, user);
    const slug = slugOf(await agent.post(START));
    await User.updateOne({ _id: user._id }, { $set: { "connectedPlatforms.0.username": "someone_else" } });
    submitted("someone_else", slug);
    expect((await agent.post(CHECK)).status).toBe(400);

    const owner = await createUser();
    await HandleClaim.create({ platform: "leetcode", handleKey: "someone_else", handle: "someone_else", userId: owner._id });
    submitted("someone_else", slugOf(await agent.post(START)));
    expect((await agent.post(CHECK)).status).toBe(409);
    expect(await isVerified(user)).toBe(false);
  });
});

describe("peak rating", () => {
  it("only goes up for the same handle and resets for a new handle", async () => {
    const user = await withLeetcode("gina");
    const sync = (username, raw) =>
      syncPlatform({
        userId: user._id,
        platform: "leetcode",
        username,
        fetchRaw: async () => raw,
        transform: platformSyncers.leetcode.transform,
      });
    const contest = (rating) => ({ attended: true, rating, ranking: 1, problemsSolved: 2, totalProblems: 4, contest: { title: "W", startTime: 1 } });

    let p = await sync("gina", rawProfile({ rating: 1700, history: [contest(1650), contest(1800), contest(1700)] }));
    expect(p.peakRating).toBe(1800);
    p = await sync("gina", rawProfile({ rating: 1600, history: [contest(1600)] }));
    expect(p.peakRating).toBe(1800);
    expect(p.stats.contestRating).toBe(1600);
    p = await sync("gina_new", rawProfile({ rating: 1500, history: [contest(1500)] }));
    expect(p.peakRating).toBe(1500);
  });
});

describe("contest badge", () => {
  it("counts for good once seen, but not for a new handle", async () => {
    const user = await withLeetcode("hana");
    const sync = async (username, badge) => {
      const raw = rawProfile({ rating: 1900, badge });
      const { contestBadge, peakBadge } = await syncPlatform({
        userId: user._id, platform: "leetcode", username, fetchRaw: async () => raw, transform: platformSyncers.leetcode.transform,
      });
      return [contestBadge, peakBadge];
    };
    // Saved before the site kept the best badge, then lost.
    await PlatformProfile.create({ userId: user._id, platform: "leetcode", handle: "hana", contestBadge: "Knight" });
    expect(await sync("hana", null)).toEqual([null, 1]);
    expect(await sync("hana", "Guardian")).toEqual(["Guardian", 2]);
    expect(await sync("hana", "Knight")).toEqual(["Knight", 2]);
    expect(await sync("hana_new", null)).toEqual([null, 0]);
  });
});

describe("nightly profile sync", () => {
  it("syncs stale profiles, skips fresh ones and logs a summary", async () => {
    const stale = await withLeetcode("stale1");
    const fresh = await withLeetcode("fresh1");
    await createUser({ onboardingCompletedAt: null, connectedPlatforms: [{ platform: "leetcode", username: "notonboarded" }] });
    await PlatformProfile.create({ userId: fresh._id, platform: "leetcode", handle: "fresh1", syncStatus: "success", lastSyncedAt: new Date() });
    leetcode.fetchLeetcodeRawData.mockResolvedValue(rawProfile({ rating: 1900 }));

    const summary = await runNightlyProfileSync({ pauseMs: 0 });
    expect(summary).toMatchObject({ students: 2, attempted: 1, fresh: 1, failed: 0 });
    expect(leetcode.fetchLeetcodeRawData).toHaveBeenCalledTimes(1);
    expect(leetcode.fetchLeetcodeRawData).toHaveBeenCalledWith("stale1", { inBackground: true });
    const profile = await PlatformProfile.findOne({ userId: stale._id });
    expect(profile.peakRating).toBe(1900);
    expect(await AuditLog.countDocuments({ action: "sync.nightly" })).toBe(1);
  });

  it("keeps going when one student fails", async () => {
    await withLeetcode("ok1");
    await withLeetcode("broken1");
    leetcode.fetchLeetcodeRawData.mockImplementation(async (h) => {
      if (h === "broken1") throw new Error("boom");
      return rawProfile({ rating: 1500 });
    });
    const summary = await runNightlyProfileSync({ pauseMs: 0 });
    expect(summary).toMatchObject({ attempted: 2, failed: 1 });
  });

  it("stops when LeetCode refuses us, blames no student, and finishes on the next try", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const h of ["r1", "r2", "r3"]) await withLeetcode(h);
    const real = leetcode.fetchLeetcodeRawData.getMockImplementation();
    leetcode.fetchLeetcodeRawData.mockImplementation(async (h) => {
      if (h !== "r1") throw Object.assign(new Error("busy"), { code: "UPSTREAM_BUSY" });
      return rawProfile({ rating: 1500, history: [] });
    });
    const first = await runNightlyProfileSync({ concurrency: 1, pauseMs: 0 });
    expect(first).toMatchObject({ students: 2, attempted: 2, failed: 1, stopped: expect.any(String) });
    expect(await PlatformProfile.countDocuments({ syncStatus: "failed" })).toBe(0);

    leetcode.fetchLeetcodeRawData.mockImplementation(async () => rawProfile({ rating: 1500, history: [] }));
    expect(await catchUpMissedSync({ pauseMs: 0 })).toMatchObject({ students: 3, fresh: 1, attempted: 2, failed: 0 });
    expect(await catchUpMissedSync({ pauseMs: 0 })).toBeNull();
    leetcode.fetchLeetcodeRawData.mockImplementation(real);
    vi.restoreAllMocks();
  });

  it("tries Codeforces students again when it refuses, and doesn't call that a LeetCode failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const users = [];
    for (const username of ["cf1", "cf2", "cf3"]) users.push(await createUser({ connectedPlatforms: [{ platform: "codeforces", username }] }));
    const { platformSyncers } = await import("../../src/services/profileSync.service.js");
    const original = { ...platformSyncers.codeforces };
    const busy = Object.assign(new Error("busy"), { code: "UPSTREAM_BUSY" });
    let calls = 0;
    platformSyncers.codeforces.transform = () => ({ stats: { totalQuestions: 40 }, peakRating: 1200 });
    // Refuses the whole first pass and the start of the first retry.
    platformSyncers.codeforces.fetchRaw = async () => { calls += 1; if (calls <= 4) throw busy; return {}; };
    try {
      expect(await runNightlyProfileSync({ pauseMs: 0, retryAfterMs: 0 })).toMatchObject({ attempted: 3, failed: 0 });
      expect(await PlatformProfile.countDocuments({ platform: "codeforces", syncStatus: "success" })).toBe(3);
      expect((await User.findById(users[2]._id).lean()).stats.totalQuestions).toBe(40);

      await PlatformProfile.deleteMany({});
      platformSyncers.codeforces.fetchRaw = async () => { throw busy; };
      const refused = await runNightlyProfileSync({ pauseMs: 0, retryAfterMs: 0 });
      expect(refused).toMatchObject({ failed: 3, leetcodeFailed: 0 });
      expect(refused.stopped).toBeUndefined();
    } finally {
      Object.assign(platformSyncers.codeforces, original);
      vi.restoreAllMocks();
    }
  });

  it("does not run twice at once", async () => {
    expect(await acquireJobLock("nightly-profile-sync", "other-server", 60_000)).toBe(true);
    expect(await runNightlyProfileSync({ pauseMs: 0 })).toEqual({ skippedLocked: true });
    await JobLock.deleteMany({});
    expect((await runNightlyProfileSync({ pauseMs: 0 })).skippedLocked).toBeUndefined();
  });
});

describe("phase 2 migration", () => {
  it("lists handles shared by more than one student, case-insensitively", async () => {
    const a = await withLeetcode("twin");
    const b = await withLeetcode("TWIN");
    await withLeetcode("solo");
    const report = await runPhase2Migration(mongoose.connection.db);
    expect(report.indexesBuilt).toBe(false);
    expect(report.duplicateHandles).toEqual([
      { platform: "leetcode", handle: "twin", students: [a.username, b.username] },
    ]);
  });
});
