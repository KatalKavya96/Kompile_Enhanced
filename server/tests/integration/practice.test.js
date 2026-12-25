// Ticking off, bookmarking and browsing questions in sheets and company kits.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";

const { default: app } = await import("../../src/app.js");
const { Sheet } = await import("../../src/models/sheet.models.js");
const { SheetTopic } = await import("../../src/models/sheetTopic.models.js");
const { SheetQuestion } = await import("../../src/models/sheetQuestion.models.js");
const { UserSheetProgress } = await import("../../src/models/userSheetProgress.models.js");
const { Company } = await import("../../src/models/company.models.js");
const { CompanyQuestion } = await import("../../src/models/companyQuestion.models.js");
const { connectTestDb, resetDb, disconnectTestDb, createUser, loginAs } = await import("../helpers.js");

beforeAll(() => connectTestDb("practice"));
beforeEach(() => resetDb());
afterAll(() => disconnectTestDb());

const missing = () => new mongoose.Types.ObjectId();

describe("a practice sheet", () => {
  let sheet, first, second, student, classmate;
  beforeEach(async () => {
    sheet = await Sheet.create({ name: "Master DSA", slug: "master-dsa", totalQuestions: 2 });
    const topic = await SheetTopic.create({ sheetId: sheet._id, code: "1", name: "Arrays", order: 0 });
    [first, second] = await SheetQuestion.create([
      { sheetId: sheet._id, topicId: topic._id, title: "Two Sum", difficulty: "easy", order: 0 },
      { sheetId: sheet._id, topicId: topic._id, title: "3Sum", difficulty: "medium", order: 1 },
    ]);
    student = await loginAs(app, await createUser());
    classmate = await loginAs(app, await createUser());
  });
  const question = (q, action) => `/api/v1/sheets/${sheet._id}/questions/${q._id}/${action}`;
  const open = async (agent) => (await agent.get("/api/v1/sheets/master-dsa")).body.data;

  it("remembers what one student solved and bookmarked, without touching a classmate's", async () => {
    expect((await student.patch(question(first, "toggle"))).body.data).toEqual({ completed: true });
    expect((await student.patch(question(second, "bookmark"))).body.data).toEqual({ bookmarked: true });

    const mine = await open(student);
    expect(mine.sheet).toMatchObject({ solvedCount: 1, bookmarkedCount: 1 });
    expect(mine.topics).toMatchObject([{
      name: "Arrays", solvedCount: 1, bookmarkedCount: 1, totalCount: 2,
      questions: [
        { title: "Two Sum", completed: true, bookmarked: false },
        { title: "3Sum", completed: false, bookmarked: true },
      ],
    }]);
    expect((await open(classmate)).sheet).toMatchObject({ solvedCount: 0, bookmarkedCount: 0 });
  });

  it("keeps the bookmark when a question is ticked and unticked", async () => {
    await student.patch(question(first, "bookmark"));
    await student.patch(question(first, "toggle"));
    expect((await student.patch(question(first, "toggle"))).body.data).toEqual({ completed: false });
    expect(await UserSheetProgress.find().lean()).toMatchObject([{ bookmarked: true, completed: false, completedAt: null }]);
  });

  it("groups bookmarks by sheet, and drops one that is removed", async () => {
    await student.patch(question(first, "bookmark"));
    const bookmarks = async (agent) => (await agent.get("/api/v1/sheets/bookmarks")).body.data;
    expect(await bookmarks(student)).toMatchObject([
      { sheetSlug: "master-dsa", questions: [{ title: "Two Sum", topicName: "Arrays", completed: false }] },
    ]);
    expect(await bookmarks(classmate)).toEqual([]);
    expect((await student.patch(question(first, "bookmark"))).body.data).toEqual({ bookmarked: false });
    expect(await bookmarks(student)).toEqual([]);
  });

  it("answers 404 for a sheet or question that isn't there, and 400 for a broken id", async () => {
    expect((await student.get("/api/v1/sheets/nope")).status).toBe(404);
    for (const action of ["toggle", "bookmark"]) {
      expect((await student.patch(question({ _id: missing() }, action))).status).toBe(404);
      expect((await student.patch(question({ _id: "abc" }, action))).status).toBeGreaterThanOrEqual(400);
    }
    expect(await UserSheetProgress.countDocuments()).toBe(0);
  });
});

describe("a company kit", () => {
  let company, student;
  const kit = (path = "") => `/api/v1/companies/${company._id}/${path}`;
  const titles = async (query) => (await student.get(kit(`questions?${query}`))).body.data.questions.map((q) => q.title);
  beforeEach(async () => {
    company = await Company.create({ name: "Google", slug: "google", totalQuestions: 3 });
    await CompanyQuestion.create([
      { companyId: company._id, title: "Two Sum", difficulty: "Easy", frequency: 90, acceptanceRate: 0.4, topics: ["Array", "Hash Table"] },
      { companyId: company._id, title: "LRU Cache (design)", difficulty: "Medium", frequency: 70, acceptanceRate: 0.6, topics: ["Design"] },
      { companyId: company._id, title: "Median", difficulty: "Hard", frequency: 80, acceptanceRate: 0.5, topics: ["Array"] },
      { companyId: missing(), title: "Another company's", difficulty: "Easy", frequency: 100 },
    ]);
    student = await loginAs(app, await createUser());
  });

  it("sorts, filters and searches its own questions only", async () => {
    expect(await titles("")).toEqual(["Two Sum", "Median", "LRU Cache (design)"]);
    expect(await titles("sortBy=acceptanceRate")).toEqual(["LRU Cache (design)", "Median", "Two Sum"]);
    expect(await titles("difficulty=Hard")).toEqual(["Median"]);
    expect(await titles("topics=Array,Design&difficulty=Medium")).toEqual(["LRU Cache (design)"]);
    expect(await titles(`search=${encodeURIComponent("cache (")}`)).toEqual(["LRU Cache (design)"]); // not a regular expression
    expect((await student.get(kit("topics"))).body.data).toEqual(["Array", "Design", "Hash Table"]);
  });

  it.each(["frequency", "acceptanceRate"])("shows every question exactly once across pages when %s ties", async (sortBy) => {
    await CompanyQuestion.insertMany(Array.from({ length: 60 }, (_, i) => (
      { companyId: company._id, title: `Tie ${i}`, difficulty: "Easy", frequency: 50, acceptanceRate: 0.3 }
    )));
    const seen = [];
    for (let page = 1; page <= 7; page += 1) seen.push(...(await titles(`sortBy=${sortBy}&limit=10&page=${page}`)));
    expect(seen).toHaveLength(63);
    expect(new Set(seen).size).toBe(63);
  });

  it("ticks a question on and off, and counts it", async () => {
    const [{ _id }] = (await student.get(kit("questions"))).body.data.questions;
    expect((await student.post(kit(`questions/${_id}/toggle`))).body.data).toEqual({ completed: true });
    const { company: counted, questions, pagination } = (await student.get(kit("questions?limit=2"))).body.data;
    expect(counted).toMatchObject({ solvedCount: 1, percentSolved: 33 });
    expect(questions.map((q) => q.completed)).toEqual([true, false]);
    expect(pagination).toEqual({ page: 1, limit: 2, totalMatched: 3, totalPages: 2 });
    expect((await student.post(kit(`questions/${_id}/toggle`))).body.data).toEqual({ completed: false });
    expect((await student.post(kit(`questions/${missing()}/toggle`))).status).toBe(404);
  });
});
