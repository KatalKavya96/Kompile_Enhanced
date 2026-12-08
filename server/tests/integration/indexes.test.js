import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";

const { indexReport } = await import("../../src/scripts/db-indexes.js");
const { connectTestDb, disconnectTestDb } = await import("../helpers.js");

beforeAll(() => connectTestDb("indexes"));
afterAll(() => disconnectTestDb());

describe("db:indexes", () => {
  it("builds every missing index, including the anti-duplicate unique ones", async () => {
    await indexReport({ apply: true });
    expect((await indexReport()).filter((r) => r.toCreate.length)).toEqual([]);
    const claims = await mongoose.connection.db.collection("handleclaims").indexes();
    expect(claims.some((i) => i.unique && i.key.platform === 1 && i.key.handleKey === 1)).toBe(true);
    const awards = await mongoose.connection.db.collection("milestoneawards").indexes();
    expect(awards.some((i) => i.unique && i.key.userId === 1 && i.key.level === 1)).toBe(true);
  });
});
