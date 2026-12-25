import { afterAll, beforeAll, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";

// Use small limits so the test is fast; production defaults are 20 per account
// and 300 per IP in 15 minutes.
process.env.AUTH_RATE_LIMIT = "3";
process.env.AUTH_IP_RATE_LIMIT = "12";
process.env.API_RATE_LIMIT = "5";
process.env.API_IP_RATE_LIMIT = "40";
const { default: app } = await import("../../src/app.js");
const { apiKey } = await import("../../src/middlewares/security.middleware.js");
const { connectTestDb, disconnectTestDb } = await import("../helpers.js");

beforeAll(() => connectTestDb("ratelimit"));
afterAll(() => disconnectTestDb());

const attempt = async (name) =>
  (await request(app).post("/api/v1/auth/login").send({ email: `${name}@nst.rishihood.edu.in`, password: "nope" })).status;

// The steps share one counter, so they run in order.
describe("login rate limit", () => {
  it("returns 429 after too many attempts on one account, whatever the letter case", async () => {
    for (let i = 0; i < 3; i += 1) expect(await attempt("x")).toBe(401);
    expect(await attempt("X")).toBe(429);
  });

  it("leaves everyone else on the same Wi-Fi able to log in", async () => {
    expect(await attempt("y")).toBe(401);
  });

  it("still stops one IP from trying many accounts", async () => {
    const statuses = [];
    for (let i = 0; i < 8; i += 1) statuses.push(await attempt(`s${i}`));
    expect(statuses[0]).toBe(401);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("API limit key", () => {
  it("is the student for a real token and the IP for a made-up one", () => {
    const real = jwt.sign({ _id: "abc" }, process.env.ACCESS_TOKEN_SECRET);
    const fake = jwt.sign({ _id: "abc" }, "wrong");
    expect(apiKey({ ip: "1.2.3.4", cookies: { accessToken: real } })).toBe("user:abc");
    expect(apiKey({ ip: "1.2.3.4", cookies: { accessToken: fake } })).toBe("1.2.3.4");
    expect(apiKey({ ip: "1.2.3.4", header: () => undefined })).toBe("1.2.3.4");
    // The other place a token is accepted. It must not come with a bigger allowance.
    expect(apiKey({ ip: "1.2.3.4", header: () => `Bearer ${real}` })).toBe("user:abc");
  });
});

it("gives a shared address room before sign-in, and each student their own limit after", async () => {
  const statuses = async (n, token) => {
    const seen = [];
    for (let i = 0; i < n; i += 1) {
      const req = request(app).get("/api/v1/auth/providers");
      seen.push((await (token ? req.set("Cookie", `accessToken=${token}`) : req)).status);
    }
    return seen;
  };
  const token = (id) => jwt.sign({ _id: id }, process.env.ACCESS_TOKEN_SECRET);
  expect(await statuses(10)).not.toContain(429);
  expect((await statuses(6, token("one"))).at(-1)).toBe(429);
  expect(await statuses(5, token("two"))).not.toContain(429);
  expect((await statuses(41)).at(-1)).toBe(429);
});
