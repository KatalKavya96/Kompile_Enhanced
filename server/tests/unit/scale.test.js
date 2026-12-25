import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLane, isBusy } from "../../src/utils/lane.js";
import { remember } from "../../src/utils/remember.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("remember", () => {
  it("loads once for everyone asking at the same time, and again after it expires", async () => {
    const load = vi.fn(async (key) => `${key}!`);
    const read = remember(load, 1000);
    expect(await Promise.all([read("a"), read("a"), read("b")])).toEqual(["a!", "a!", "b!"]);
    expect(load).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1001);
    await read("a");
    expect(load).toHaveBeenCalledTimes(3);
    read.clear();
    await read("a");
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("never remembers a failure", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("up");
    const read = remember(load, 1000);
    await expect(read()).rejects.toThrow("down");
    expect(await read()).toBe("up");
  });
});

describe("lane to an outside site", () => {
  const refusal = Object.assign(new Error("429"), { refused: true });
  const lane = (options) => createLane({ site: "X", gapMs: 100, pauseMs: 1000, isRefusal: (e) => e.refused, ...options });

  it("spaces calls out and lets students go before the nightly job", async () => {
    const run = lane();
    const order = [];
    const t0 = Date.now();
    const call = (name) => async () => { order.push([name, Date.now() - t0]); };
    run(call("first"));
    run(call("nightly"), { inBackground: true });
    run(call("student"));
    await vi.advanceTimersByTimeAsync(500);
    expect(order).toEqual([["first", 0], ["student", 100], ["nightly", 200]]);
  });

  it("stops calling after a refusal, for longer each time, then recovers", async () => {
    const run = lane();
    const call = vi.fn().mockRejectedValueOnce(refusal).mockRejectedValueOnce(refusal).mockResolvedValue("ok");
    const failed = async () => isBusy(await run(call).catch((e) => e));
    const waiting = [run(call), run(call)].map((p) => p.catch((e) => e));
    await vi.advanceTimersByTimeAsync(0);
    for (const p of waiting) expect(await p).toMatchObject({ code: "UPSTREAM_BUSY", statusCode: 503 });
    expect(await failed()).toBe(true);
    expect(call).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(await failed()).toBe(true); // refused again: now a 2 second pause
    await vi.advanceTimersByTimeAsync(1500);
    expect(await failed()).toBe(true);
    expect(call).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(500);
    expect(await run(call)).toBe("ok");
  });

  it("turns students away instead of keeping them in an endless queue, and passes other errors on", async () => {
    const run = lane({ maxWaiting: 1 });
    run(async () => {});
    const queued = run(async () => { throw new Error("not found"); }).catch((e) => e.message);
    expect(isBusy(await run(async () => {}).catch((e) => e))).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(await queued).toBe("not found");
  });
});
