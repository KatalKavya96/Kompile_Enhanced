import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import mongoose from "mongoose";

const { default: app } = await import("../../src/app.js");
const { Sheet } = await import("../../src/models/sheet.models.js");
const { Company } = await import("../../src/models/company.models.js");
const { UserSheetProgress } = await import("../../src/models/userSheetProgress.models.js");
const { UserCompanyProgress } = await import("../../src/models/userCompanyProgress.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("catalog"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const id = () => new mongoose.Types.ObjectId();

it("counts only this student's solves on each sheet and company", async () => {
  const [me, other] = [await createUser(), await createUser()];
  const [a, b] = await Sheet.create([{ name: "A", slug: "a", totalQuestions: 4 }, { name: "B", slug: "b", totalQuestions: 0 }]);
  const [x, y] = await Company.create([{ name: "X", slug: "x", totalQuestions: 2 }, { name: "Y", slug: "y", totalQuestions: 5 }]);
  await UserSheetProgress.create([
    { userId: me._id, sheetId: a._id, questionId: id(), completed: true },
    { userId: me._id, sheetId: a._id, questionId: id(), bookmarked: true },
    { userId: other._id, sheetId: b._id, questionId: id(), completed: true },
  ]);
  await UserCompanyProgress.create([
    { userId: me._id, companyId: x._id, questionId: id() },
    { userId: other._id, companyId: y._id, questionId: id() },
  ]);
  const agent = await loginAs(app, me);
  const sheets = (await agent.get("/api/v1/sheets")).body.data;
  expect(sheets.map((s) => [s.slug, s.solvedCount, s.percentSolved]).sort()).toEqual([["a", 1, 25], ["b", 0, 0]]);
  const { companies } = (await agent.get("/api/v1/companies")).body.data;
  expect(companies.map((c) => [c.slug, c.solvedCount, c.percentSolved])).toEqual([["x", 1, 50], ["y", 0, 0]]);
});

it("leaves a year of activity out of the account record but keeps it on the stats route", async () => {
  const me = await createUser({ stats: { totalQuestions: 9, heatmap: [{ date: new Date(), count: 2 }], lastSyncedAt: new Date() } });
  const agent = await loginAs(app, me);
  expect((await agent.get("/api/v1/auth/current-user")).body.data).not.toHaveProperty("stats");
  expect((await agent.get(`/api/v1/users/profile/${me.username}`)).body.data.user).not.toHaveProperty("stats");
  expect((await agent.get("/api/v1/platforms/stats")).body.data.stats).toMatchObject({ totalQuestions: 9, heatmap: [{ count: 2 }] });
});
