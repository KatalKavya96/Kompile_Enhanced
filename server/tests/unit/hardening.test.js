import { describe, expect, it } from "vitest";
import request from "supertest";
import { checkEnv } from "../../src/config/env.js";

const { default: app } = await import("../../src/app.js");

const good = {
  NODE_ENV: "production",
  MONGO_URL: "mongodb+srv://x",
  ACCESS_TOKEN_SECRET: "a".repeat(40),
  REFRESH_TOKEN_SECRET: "b".repeat(40),
  ACCESS_TOKEN_EXPIRY: "15m",
  REFRESH_TOKEN_EXPIRY: "7d",
  CORS_ORIGIN: "https://kompile.example.com",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
};

describe("startup config check", () => {
  it("passes a sound production config", () => {
    expect(checkEnv(good)).toEqual([]);
  });

  it.each([
    [{ MONGO_URL: "" }, /MONGO_URL/],
    [{ ACCESS_TOKEN_SECRET: "short" }, /at least 32/],
    [{ REFRESH_TOKEN_SECRET: "replace_with_a_different_long_random_secret" }, /example value/],
    [{ REFRESH_TOKEN_SECRET: "a".repeat(40) }, /must be different/],
    [{ CORS_ORIGIN: "" }, /CORS_ORIGIN must list/],
    [{ CORS_ORIGIN: "*" }, /can't be \*/],
    [{ CORS_ORIGIN: "http://kompile.example.com" }, /https/],
  ])("rejects %o", (override, message) => {
    expect(checkEnv({ ...good, ...override }).join("\n")).toMatch(message);
  });

  it("is relaxed in development but still needs the basics", () => {
    expect(checkEnv({ ...good, NODE_ENV: "development", ACCESS_TOKEN_SECRET: "dev", CORS_ORIGIN: "" })).toEqual([]);
    expect(checkEnv({ NODE_ENV: "development" }).length).toBe(5);
  });
});

describe("request plumbing", () => {
  it("tags every response with a request id, reusing a safe incoming one", async () => {
    const fresh = await request(app).get("/api/v1/healthcheck");
    expect(fresh.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    const reused = await request(app).get("/api/v1/healthcheck").set("X-Request-Id", "abc12345-trace");
    expect(reused.headers["x-request-id"]).toBe("abc12345-trace");
    const unsafe = await request(app).get("/api/v1/healthcheck").set("X-Request-Id", "<script>");
    expect(unsafe.headers["x-request-id"]).not.toBe("<script>");
  });

  it("answers disallowed origins with 403, not a 500", async () => {
    const res = await request(app).get("/api/v1/healthcheck").set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });

  it("reports not ready while the database is down", async () => {
    const res = await request(app).get("/api/v1/healthcheck/ready");
    expect(res.status).toBe(503);
    expect(res.body.data).toEqual({ db: false });
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});
