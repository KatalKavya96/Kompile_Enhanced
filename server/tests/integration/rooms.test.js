// Rooms, room contests and the older leaderboard, from a student's side.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";

const leetcode = vi.hoisted(() => ({ fetchRecentLeetcodeAccepted: vi.fn() }));
vi.mock("../../src/services/leetcode.service.js", async (orig) => ({ ...(await orig()), ...leetcode }));

const { default: app } = await import("../../src/app.js");
const { PlatformProfile, User } = await import("../../src/models/user.models.js");
const { Room } = await import("../../src/models/room.models.js");
const { RoomMember } = await import("../../src/models/roomMember.models.js");
const { RoomContest, RoomContestSolve } = await import("../../src/models/roomContest.models.js");
const { Sheet } = await import("../../src/models/sheet.models.js");
const { SheetQuestion } = await import("../../src/models/sheetQuestion.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(async () => {
  await connectTestDb("rooms");
  await Promise.all([RoomMember.init(), RoomContestSolve.init()]); // the unique indexes
});
beforeEach(async () => {
  leetcode.fetchRecentLeetcodeAccepted.mockReset();
  await resetDb();
});
afterAll(() => disconnectTestDb());

const MINUTE = 60_000;
const ROOMS = "/api/v1/rooms";
const signUp = async (handle) => {
  const user = await createUser({ connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: true }] });
  return { user, agent: await loginAs(app, user) };
};
const newRoom = async ({ agent }, body = { name: "Pod room" }) => (await agent.post(ROOMS).send(body)).body.data.room;
const join = ({ agent }, room) => agent.post(`${ROOMS}/join-room`).send({ inviteCode: room.inviteCode });

describe("rooms", () => {
  let owner, friend, stranger;
  beforeEach(async () => {
    owner = await signUp("owner_lc");
    friend = await signUp("friend_lc");
    stranger = await signUp("stranger_lc");
  });

  it("lets a friend in with the code, once, until the room is full", async () => {
    const room = await newRoom(owner, { name: "Two of us", maxMembers: 2 });
    expect((await friend.agent.post(`${ROOMS}/join-room`).send({ inviteCode: "WRONG1" })).status).toBe(404);
    expect((await join(friend, room)).status).toBe(200);
    expect((await join(friend, room)).status).toBe(400);
    const full = await join(stranger, room);
    expect([full.status, full.body.message]).toEqual([400, "This room is full"]);

    const { rooms } = (await friend.agent.get(`${ROOMS}/mine`)).body.data;
    expect(rooms).toMatchObject([{ name: "Two of us", role: "member", memberCount: 2 }]);
  });

  it("shows the room, its contests and its leaderboard to members only", async () => {
    const room = await newRoom(owner);
    const detail = await owner.agent.get(`${ROOMS}/${room._id}`);
    expect(detail.body.data).toMatchObject({ viewerRole: "admin", canCreateContests: true, members: [{ username: owner.user.username }] });
    for (const path of [`${ROOMS}/${room._id}`, `${ROOMS}/${room._id}/contests`, `/api/v1/leaderboard/rooms/${room._id}/leaderboard`]) {
      expect((await stranger.agent.get(path)).status).toBe(403);
    }
  });

  it("passes the room on when its admin leaves, and deletes an empty one", async () => {
    const room = await newRoom(owner);
    await join(friend, room);
    expect((await owner.agent.post(`${ROOMS}/${room._id}/leave`)).status).toBe(200);
    expect((await friend.agent.get(`${ROOMS}/${room._id}`)).body.data.viewerRole).toBe("admin");
    expect((await owner.agent.post(`${ROOMS}/${room._id}/leave`)).status).toBe(404);
    await friend.agent.post(`${ROOMS}/${room._id}/leave`);
    expect([await Room.countDocuments(), await RoomMember.countDocuments()]).toEqual([0, 0]);
  });
});

describe("a room contest", () => {
  let owner, friend, contests, questions;
  beforeEach(async () => {
    owner = await signUp("owner_lc");
    friend = await signUp("friend_lc");
    const room = await newRoom(owner);
    await join(friend, room);
    contests = `${ROOMS}/${room._id}/contests`;
    const sheet = await Sheet.create({ name: "Master DSA", slug: "master-dsa-gfg-leetcode" });
    questions = await SheetQuestion.create(["two-sum", "3sum"].map((slug, order) => ({
      sheetId: sheet._id, topicId: new mongoose.Types.ObjectId(), title: slug, order,
      difficulty: ["easy", "medium"][order], links: { leetcode: `https://leetcode.com/problems/${slug}/` },
    })));
  });
  const form = (over = {}) => ({
    title: "Sprint", startsAt: new Date(Date.now() + 5 * MINUTE).toISOString(), durationMinutes: 30, questionCount: 2,
    points: { easy: 10, medium: 20, hard: 30 }, questions: questions.map((q) => ({ questionId: String(q._id) })), ...over,
  });
  const create = async (body) => (await owner.agent.post(contests).send(body ?? form())).body.data.contest;
  // Moves a saved contest so that it started two minutes ago.
  const startNow = ({ _id }) => RoomContest.updateOne({ _id }, { $set: { startsAt: new Date(Date.now() - 2 * MINUTE) } });
  const acceptedNow = (slug, id) => leetcode.fetchRecentLeetcodeAccepted.mockResolvedValue(
    [{ id, titleSlug: slug, timestamp: String(Math.floor((Date.now() - MINUTE) / 1000)) }],
  );
  const verify = ({ agent }, contest, q) => agent.post(`${contests}/${contest._id}/questions/${q._id}/verify`);

  it("is created by the room admin, or by a member the admin allows", async () => {
    expect((await friend.agent.get(`${contests}/catalog`)).status).toBe(403);
    expect((await friend.agent.post(contests).send(form())).status).toBe(403);
    const permission = contests.replace("/contests", `/members/${friend.user._id}/contest-permission`);
    expect((await friend.agent.patch(permission).send({ canCreateContests: true })).status).toBe(403);
    expect((await owner.agent.patch(permission).send({ canCreateContests: "yes" })).status).toBe(400);
    expect((await owner.agent.patch(permission).send({ canCreateContests: true })).status).toBe(200);

    const { questions: offered } = (await friend.agent.get(`${contests}/catalog`)).body.data;
    expect(offered.map((q) => q.slug).sort()).toEqual(["3sum", "two-sum"]);
    expect((await friend.agent.post(contests).send(form())).status).toBe(201);
    expect((await friend.agent.get(contests)).body.data.contests).toMatchObject([{ title: "Sprint", questionCount: 2 }]);
  });

  it("refuses a form that can't be run fairly", async () => {
    const [first] = questions.map((q) => ({ questionId: String(q._id) }));
    for (const bad of [
      { title: " " },
      { durationMinutes: 0 },
      { startsAt: new Date(Date.now() - MINUTE).toISOString() },
      { points: { easy: -1, medium: 1, hard: 1 } },
      { questionCount: 3 },
      { questions: [first, first] },
      { questions: [first, { questionId: String(new mongoose.Types.ObjectId()) }] },
    ]) {
      expect((await owner.agent.post(contests).send(form(bad))).status, JSON.stringify(bad)).toBe(400);
    }
    expect(await RoomContest.countDocuments()).toBe(0);
  });

  it("keeps the questions hidden and scoring closed until it starts", async () => {
    const contest = await create();
    expect((await friend.agent.get(`${contests}/${contest._id}/leaderboard`)).body.data).toMatchObject({ questions: [], standings: [], canEndContest: false });
    expect((await verify(friend, contest, questions[0])).status).toBe(409);
    expect((await owner.agent.post(`${contests}/${contest._id}/end`)).status).toBe(409);
    expect(leetcode.fetchRecentLeetcodeAccepted).not.toHaveBeenCalled();
  });

  it("scores each solve once and adds it to the room's points", async () => {
    const contest = await create();
    await startNow(contest);
    leetcode.fetchRecentLeetcodeAccepted.mockResolvedValue([]);
    expect((await verify(friend, contest, questions[1])).status).toBe(422);

    acceptedNow("3sum", "1");
    for (let i = 0; i < 2; i += 1) expect((await verify(friend, contest, questions[1])).status).toBe(200);
    acceptedNow("two-sum", "2");
    await verify(owner, contest, questions[0]);

    const board = (await friend.agent.get(`${contests}/${contest._id}/leaderboard`)).body.data;
    expect(board.standings.map((s) => [s.username, s.points, s.solved, s.rank])).toEqual([
      [friend.user.username, 20, 1, 1], [owner.user.username, 10, 1, 2],
    ]);
    expect(board.verifiedQuestionIds).toEqual([String(questions[1]._id)]);
    const points = await owner.agent.get(contests.replace(ROOMS, "/api/v1/leaderboard/rooms").replace("/contests", "/leaderboard?metric=contestPoints"));
    expect(points.body.data.map((r) => [r.username, r.value, r.rank])).toEqual([[friend.user.username, 20, 1], [owner.user.username, 10, 2]]);
  });

  it("doesn't let two students score with the same LeetCode account", async () => {
    const contest = await create();
    await startNow(contest);
    acceptedNow("two-sum", "1");
    await verify(owner, contest, questions[0]);
    await User.updateOne({ _id: friend.user._id }, { $set: { "connectedPlatforms.0.username": "OWNER_lc" } });
    expect((await verify(friend, contest, questions[0])).status).toBe(409);
    expect(await RoomContestSolve.countDocuments()).toBe(1);
  });

  it("can be ended early, but not by just any member", async () => {
    const contest = await create();
    await startNow(contest);
    expect((await friend.agent.post(`${contests}/${contest._id}/end`)).status).toBe(403);
    expect((await owner.agent.post(`${contests}/${contest._id}/end`)).status).toBe(200);
    expect((await owner.agent.post(`${contests}/${contest._id}/end`)).status).toBe(409);
  });
});

it("ranks Codeforces ratings for the whole pod and inside a room", async () => {
  const [a, b, c] = [await signUp("a_lc"), await signUp("b_lc"), await signUp("c_lc")];
  await User.updateMany({}, { $set: { "stats.totalQuestions": 5 } });
  const rating = ({ user }, contestRating) =>
    PlatformProfile.create({ userId: user._id, platform: "codeforces", handle: user.username, syncStatus: "success", stats: { contestRating } });
  await Promise.all([rating(a, 1200), rating(b, 1500), rating(c, 1900)]);
  const room = await newRoom(a);
  await join(b, room);
  const board = async (path) => (await a.agent.get(`/api/v1/leaderboard/${path}`)).body.data.map((r) => [r.rank, r.username, r.value]);
  const [nameA, nameB, nameC] = [a, b, c].map(({ user }) => user.username);
  expect(await board("leaderboard?metric=codeforcesRating")).toEqual([[1, nameC, 1900], [2, nameB, 1500], [3, nameA, 1200]]);
  expect(await board("leaderboard?metric=codeforcesRating&limit=1&page=2")).toEqual([[2, nameB, 1500]]);
  expect(await board(`rooms/${room._id}/leaderboard?metric=codeforcesRating`)).toEqual([[1, nameB, 1500], [2, nameA, 1200]]);
});
