// Staying signed in: the access token lasts 15 minutes, so every student relies
// on this many times a day.
import { AxiosError } from "axios";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let api, SIGNED_OUT, calls, answer, events, assign;

const reply = (config, status, data = {}) => {
  const response = { status, data, config, headers: {} };
  if (status < 400) return response;
  throw new AxiosError(`status ${status}`, undefined, config, null, response);
};

beforeEach(async () => {
  events = [];
  assign = vi.fn();
  vi.stubGlobal("window", {
    dispatchEvent: (event) => events.push(event.type),
    location: { pathname: "/workspace", assign },
  });
  vi.stubGlobal("navigator", {}); // no lock support, as in older browsers
  vi.resetModules();
  ({ default: api, SIGNED_OUT } = await import("../src/api/axiosInstance.js"));
  calls = [];
  api.defaults.adapter = async (config) => {
    calls.push(config.url);
    await new Promise((resolve) => setTimeout(resolve)); // requests overlap, as real ones do
    return answer(config);
  };
});
afterEach(() => vi.unstubAllGlobals());

// A server whose token has run out until someone refreshes it.
const expired = () => {
  let fresh = false;
  return (config) => {
    if (config.url === "/auth/refresh-token") { fresh = true; return reply(config, 200); }
    return fresh ? reply(config, 200, { page: config.url }) : reply(config, 401);
  };
};

it("renews an expired session once for a page's requests, and repeats them", async () => {
  answer = expired();
  const results = await Promise.all([api.get("/a"), api.get("/b"), api.get("/c")]);
  expect(results.map((r) => r.data.page)).toEqual(["/a", "/b", "/c"]);
  expect(calls.filter((url) => url === "/auth/refresh-token")).toHaveLength(1);
  expect(events).toEqual([]);
});

it("can renew again when the next token runs out", async () => {
  for (let i = 0; i < 2; i += 1) {
    answer = expired();
    expect((await api.get("/a")).status).toBe(200);
  }
  expect(calls.filter((url) => url === "/auth/refresh-token")).toHaveLength(2);
});

it("signs the student out when the session can't be renewed", async () => {
  answer = (config) => reply(config, 401);
  await expect(api.get("/a")).rejects.toMatchObject({ response: { status: 401 } });
  expect(events).toEqual([SIGNED_OUT]);
  expect(calls).toEqual(["/a", "/auth/refresh-token"]);
});

it("doesn't loop when a request is refused even after renewing", async () => {
  answer = (config) => reply(config, config.url === "/auth/refresh-token" ? 200 : 401);
  await expect(api.get("/a")).rejects.toMatchObject({ response: { status: 401 } });
  expect(calls).toEqual(["/a", "/auth/refresh-token", "/a"]);
});

it("treats a wrong password as an answer, not an expired session", async () => {
  answer = (config) => reply(config, 401);
  await expect(api.post("/auth/login")).rejects.toMatchObject({ response: { status: 401 } });
  expect(calls).toEqual(["/auth/login"]);
});

it("sends a student who hasn't finished setting up to onboarding", async () => {
  answer = (config) => reply(config, 403, { code: "ONBOARDING_REQUIRED" });
  await expect(api.get("/a")).rejects.toThrow();
  expect(assign).toHaveBeenCalledWith("/onboarding");
  answer = (config) => reply(config, 403, {});
  await expect(api.get("/b")).rejects.toThrow();
  expect(assign).toHaveBeenCalledTimes(1);
});

it("tells the page when the student isn't on the list, without reloading or signing out", async () => {
  answer = (config) => reply(config, 403, { code: "NOT_ON_LIST" });
  await expect(api.get("/a")).rejects.toThrow();
  expect(events).toEqual(["kompile:not-on-list"]);
  expect(assign).not.toHaveBeenCalled();
  expect(calls).toEqual(["/a"]);
});
