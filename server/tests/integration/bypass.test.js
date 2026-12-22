// Ways a student (or an outsider) could get something they haven't earned.
// Each test failed before the fix it covers.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/utils/mail.js", async (orig) => ({
  ...(await orig()),
  sendEmail: vi.fn(async () => {}),
}));
vi.mock("../../src/services/contestEvent.service.js", () => ({
  fetchAndStoreContests: vi.fn(async () => 0),
}));
vi.mock("../../src/services/leetcode.service.js", () => ({
  fetchLeetcodeOwnershipProfile: vi.fn(),
  fetchLeetcodeRawData: vi.fn(),
  fetchRecentLeetcodeAccepted: vi.fn(async () => []),
}));

const { default: app } = await import("../../src/app.js");
const { User, PlatformProfile } = await import("../../src/models/user.models.js");
const { HandleClaim } = await import("../../src/models/handleClaim.models.js");
const { EventScore, MilestoneAward, MilestoneLevel } = await import("../../src/models/milestone.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { Room } = await import("../../src/models/room.models.js");
const { RoomContest, RoomContestSolve } = await import("../../src/models/roomContest.models.js");
const { Company } = await import("../../src/models/company.models.js");
const { CompanyQuestion } = await import("../../src/models/companyQuestion.models.js");
const leetcode = await import("../../src/services/leetcode.service.js");
const { applyHandle } = await import("../../src/utils/handles.js");
const { recomputeUserStats } = await import("../../src/services/userStats.service.js");
const { runMilestoneMocksMigration } = await import("../../src/migrations/2026-12-milestone-mocks.js");
const mongoose = (await import("mongoose")).default;
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("bypass");
  await Promise.all([HandleClaim.init(), MilestoneAward.init(), EventScore.init()]);
});
beforeEach(async () => {
  await resetDb();
  vi.clearAllMocks();
});
afterAll(() => disconnectTestDb());

const withLeetcode = (username, isVerified = false, extra = {}) =>
  createUser({ connectedPlatforms: [{ platform: "leetcode", username, isVerified }], ...extra });
const adminAgent = async () => loginAs(app, await createUser({ role: "admin" }));

describe("borrowing a stronger LeetCode account", () => {
  // The student proves their own account and switches to a friend's in the same
  // moment: the switch loads the user, verification finishes, the switch saves.
  it("a handle change saved after a verification still ends up unverified", async () => {
    const { _id } = await withLeetcode("own_account");
    const loadedBySwitch = await User.findById(_id);
    await User.updateOne(
      { _id, "connectedPlatforms.username": "own_account" },
      { $set: { "connectedPlatforms.$.isVerified": true, "connectedPlatforms.$.verifiedAt": new Date() } },
    );
    applyHandle(loadedBySwitch, "leetcode", "strong_friend");
    await loadedBySwitch.save({ validateBeforeSave: false });

    const [entry] = (await User.findById(_id).lean()).connectedPlatforms;
    expect(entry).toMatchObject({ username: "strong_friend", isVerified: false, verifiedAt: null });
  });

  it("the same race through the real endpoints never verifies the friend", async () => {
    const user = await withLeetcode("own_account");
    const agent = await loginAs(app, user);
    for (let i = 0; i < 8; i += 1) {
      await User.updateOne(
        { _id: user._id },
        { $set: { connectedPlatforms: [{ platform: "leetcode", username: "own_account" }] } },
      );
      await HandleClaim.deleteMany({});
      const { code } = (await agent.post("/api/v1/platforms/verify/leetcode/start")).body.data;
      leetcode.fetchLeetcodeOwnershipProfile.mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, i));
        return { username: "own_account", aboutMe: code, realName: "" };
      });
      await Promise.all([
        agent.post("/api/v1/platforms/verify/leetcode/check"),
        agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "strong_friend" }),
      ]);
      const [entry] = (await User.findById(user._id).lean()).connectedPlatforms;
      expect(entry.username === "strong_friend" && entry.isVerified).toBe(false);
    }
  });

  it("changing only the capital letters keeps the proof", async () => {
    const user = await withLeetcode("My_Account", true);
    const agent = await loginAs(app, user);
    const res = await agent.put("/api/v1/users/update-basic-info").send({ leetcodeUsername: "my_account" });
    expect(res.status).toBe(200);
    expect(res.body.data.user.connectedPlatforms[0]).toMatchObject({ username: "My_Account", isVerified: true });
  });

  it("an unverified account can't score in a room contest", async () => {
    const user = await withLeetcode("strong_friend");
    const roomId = new mongoose.Types.ObjectId();
    const questionId = new mongoose.Types.ObjectId();
    await RoomMember.create({ roomId, userId: user._id });
    const now = Date.now();
    const contest = await RoomContest.create({
      roomId, createdBy: user._id, title: "Sprint",
      startsAt: new Date(now - 60_000), endsAt: new Date(now + 60_000), verificationEndsAt: new Date(now + 240_000),
      points: { easy: 1, medium: 2, hard: 3 },
      questions: [{ questionId, title: "Two Sum", slug: "two-sum", difficulty: "easy" }],
    });
    leetcode.fetchRecentLeetcodeAccepted.mockResolvedValue([
      { id: "7", titleSlug: "two-sum", timestamp: String(Math.floor(now / 1000)) },
    ]);
    const agent = await loginAs(app, user);
    const url = `/api/v1/rooms/${roomId}/contests/${contest._id}/questions/${questionId}/verify`;
    expect((await agent.post(url)).status).toBe(403);
    expect(await RoomContestSolve.countDocuments()).toBe(0);

    await User.updateOne({ _id: user._id }, { $set: { "connectedPlatforms.0.isVerified": true } });
    expect((await agent.post(url)).status).toBe(200);
  });
});

describe("milestone review", () => {
  const event = async (agent, over = {}) =>
    (await agent.post("/api/v1/admin/milestones/events").send({
      level: 1, kind: "contest", title: "M1", heldAt: "2026-12-01", maxScore: 100, ...over,
    }));

  it("an admin can't approve or reject their own request, but another admin can", async () => {
    const self = await withLeetcode("boss", true, { role: "admin" });
    await PlatformProfile.create({
      userId: self._id, platform: "leetcode", handle: "boss", syncStatus: "success", stats: { totalQuestions: 200 },
    });
    const agent = await loginAs(app, self);
    const eventId = (await event(agent)).body.data.event._id;
    await agent.post(`/api/v1/admin/milestones/events/${eventId}/scores`).send({ scores: [{ email: self.email, score: 90 }] });
    const submitted = await agent.post("/api/v1/milestones/submit");
    expect(submitted.status).toBe(201);
    const url = `/api/v1/admin/milestones/submissions/${submitted.body.data.submission._id}`;
    expect((await agent.post(`${url}/approve`)).status).toBe(403);
    expect((await agent.post(`${url}/reject`).send({ note: "no" })).status).toBe(403);
    expect(await MilestoneAward.countDocuments()).toBe(0);
    expect((await (await adminAgent()).post(`${url}/approve`)).status).toBe(200);
  });

  it.each(["", "  ", null, true, [], [90], "abc", undefined])("a score of %j is refused and keeps the real one", async (bad) => {
    const s = await createUser();
    const agent = await adminAgent();
    const url = `/api/v1/admin/milestones/events/${(await event(agent)).body.data.event._id}/scores`;
    await agent.post(url).send({ scores: [{ email: s.email, score: "80" }] });
    const res = await agent.post(url).send({ scores: [{ email: s.email, score: bad }] });
    expect(res.body.data).toMatchObject({ saved: 0, invalid: [s.email] });
    expect((await EventScore.findOne({ userId: s._id })).score).toBe(80);
  });

  it("bad event details are a clear 400", async () => {
    const agent = await adminAgent();
    expect((await event(agent, { title: "x".repeat(121) })).status).toBe(400);
    expect((await event(agent, { maxScore: 0.5 })).status).toBe(400);
  });

  it("M2 needs the AI mock and M3 needs both; old databases are updated once", async () => {
    const levels = (await request(app).get("/api/v1/milestones/levels")).body.data.levels;
    const kinds = (n) => levels.find((l) => l.level === n).criteria.filter((c) => c.type === "event_score").map((c) => c.eventKind);
    expect([kinds(1), kinds(2), kinds(3)]).toEqual([["contest"], ["mock"], ["contest", "mock"]]);

    const old = { type: "event_score", stage: "validation", eventKind: "contest", minPercent: 70 };
    const q = { type: "questions_total", stage: "predicted", min: 1 };
    await MilestoneLevel.updateOne({ level: 2 }, { $set: { criteria: [q, q, old] } });
    await MilestoneLevel.updateOne({ level: 3 }, { $set: { criteria: [q, old] } }); // an admin's own version
    const { db } = mongoose.connection;
    expect(await runMilestoneMocksMigration(db)).toMatchObject({ updated: [2], changedByAdmin: [3], applied: false });
    expect((await MilestoneLevel.findOne({ level: 2 })).criteria[2].eventKind).toBe("contest");
    await runMilestoneMocksMigration(db, { apply: true });
    expect((await MilestoneLevel.findOne({ level: 2 })).criteria[2].eventKind).toBe("mock");
    expect((await runMilestoneMocksMigration(db, { apply: true })).updated).toEqual([]);
  });
});

describe("bad input is refused, not a server error", () => {
  it("company search treats special characters as plain text", async () => {
    const company = await Company.create({ name: "Acme", slug: "acme" });
    await CompanyQuestion.create({ companyId: company._id, title: "Two Sum (easy)", link: "https://x.test/1", difficulty: "Easy" });
    const agent = await loginAs(app, await createUser());
    const search = (qs) => agent.get(`/api/v1/companies/${company._id}/questions?${qs}`);
    expect((await search("search=(easy")).body.data.pagination.totalMatched).toBe(1);
    expect((await search("search=.*")).body.data.pagination.totalMatched).toBe(0);
    expect((await search("topics=a&topics=b")).status).toBe(422);
  });

  it.each([[{ a: 1 }], [["x"]], ["x".repeat(61)], ["   "]])("room name %j", async (name) => {
    const agent = await loginAs(app, await createUser());
    expect((await agent.post("/api/v1/rooms").send({ name })).status).toBe(422);
  });

  it("an unknown sheet is a 404", async () => {
    const agent = await loginAs(app, await createUser());
    expect((await agent.get("/api/v1/sheets/nope")).status).toBe(404);
  });
});

describe("caching", () => {
  it("never lets the browser keep an error or a changed resource list", async () => {
    const missing = await request(app).get("/api/v1/platforms/stats/nobody");
    expect([missing.status, missing.headers["cache-control"]]).toEqual([404, "no-store"]);
    const list = await (await loginAs(app, await createUser())).get("/api/v1/resources");
    expect(list.headers["cache-control"]).toBeUndefined();
  });
});

describe("leaving a room", () => {
  it("passes the room to the longest-standing member when its only admin leaves", async () => {
    const [owner, first, second] = [await createUser(), await createUser(), await createUser()];
    const agent = await loginAs(app, owner);
    const { room } = (await agent.post("/api/v1/rooms").send({ name: "Grind" })).body.data;
    for (const u of [first, second]) {
      await (await loginAs(app, u)).post("/api/v1/rooms/join-room").send({ inviteCode: room.inviteCode });
    }
    expect((await agent.post(`/api/v1/rooms/${room._id}/leave`)).status).toBe(200);
    expect((await RoomMember.findOne({ userId: first._id })).role).toBe("admin");
    expect((await RoomMember.findOne({ userId: second._id })).role).toBe("member");
    expect(await Room.countDocuments()).toBe(1);
  });
});

describe("profile stats", () => {
  it("keeps the number of questions solved per language", async () => {
    const user = await createUser();
    await PlatformProfile.create({
      userId: user._id, platform: "leetcode", handle: "x", languages: [{ name: "C++", count: 120 }, { name: "Python", count: 30 }],
    });
    await recomputeUserStats(user._id);
    const { languages } = (await User.findById(user._id)).stats;
    expect(languages.map(({ name, count }) => [name, count])).toEqual([["C++", 120], ["Python", 30]]);
  });
});
