import { afterEach, expect, it, vi } from "vitest";

process.env.CODEFORCES_GAP_MS = "20";
const { fetchCodeforcesData } = await import("../../src/services/codeforces.service.js");
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const answers = {
  "user.info": { status: "OK", result: [{ handle: "ann" }] },
  "user.rating": { status: "OK", result: [] },
  "user.status": { status: "OK", result: [] },
};
const stubFetch = (override = {}) => {
  const calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    const method = new URL(url).pathname.split("/").at(-1);
    calls.push([method, Date.now()]);
    return new Response(JSON.stringify({ ...answers, ...override }[method]));
  }));
  return calls;
};

it("spaces out calls even when students sync at the same time", async () => {
  // A fake clock, stepped 1 ms at a time, so a busy machine can't change the gaps.
  vi.useFakeTimers();
  const calls = stubFetch();
  const synced = Promise.all([fetchCodeforcesData("ann"), fetchCodeforcesData("bob")]);
  await vi.waitFor(() => expect(calls).toHaveLength(6), { interval: 1 });
  await synced;
  expect(calls.map(([method]) => method)).toEqual([...Object.keys(answers), ...Object.keys(answers)]);
  for (let i = 1; i < calls.length; i += 1) expect(calls[i][1] - calls[i - 1][1]).toBeGreaterThanOrEqual(20);
});

it("asks once for a wrong username, and calls a refusal busy rather than not found", async () => {
  const calls = stubFetch({ "user.info": { status: "FAILED", comment: "handles: User with handle x not found" } });
  await expect(fetchCodeforcesData("x")).rejects.toMatchObject({ statusCode: 404 });
  expect(calls).toHaveLength(1);
  stubFetch({ "user.info": { status: "FAILED", comment: "Call limit exceeded" } });
  await expect(fetchCodeforcesData("ann")).rejects.toMatchObject({ code: "UPSTREAM_BUSY" });
});
