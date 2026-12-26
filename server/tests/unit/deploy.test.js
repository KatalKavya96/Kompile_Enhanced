import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyPublicUrl } from "../../src/config/load-env.js";
import { checkEnv } from "../../src/config/env.js";
import { serveSite } from "../../src/middlewares/site.middleware.js";
import { isEmailConfigured, renderEmail } from "../../src/utils/mail.js";
import { toCsv } from "../../src/utils/csv.js";
import { DEFAULT_MILESTONE_LEVELS } from "../../src/config/milestoneDefaults.js";

afterEach(() => vi.unstubAllEnvs());

describe("one public address", () => {
  it("fills in what depends on it and keeps values that are set", () => {
    const env = { RENDER_EXTERNAL_URL: "https://pod.onrender.com/", CLIENT_URL: "https://mine.example" };
    applyPublicUrl(env);
    expect(env).toMatchObject({
      CORS_ORIGIN: "https://pod.onrender.com",
      CLIENT_URL: "https://mine.example",
      GOOGLE_CALLBACK_URL: "https://pod.onrender.com/api/v1/auth/google/callback",
    });
  });
});

describe("startup check for sign-in", () => {
  const base = {
    NODE_ENV: "production", MONGO_URL: "x", ACCESS_TOKEN_SECRET: "a".repeat(40), REFRESH_TOKEN_SECRET: "b".repeat(40),
    ACCESS_TOKEN_EXPIRY: "15m", REFRESH_TOKEN_EXPIRY: "7d", CORS_ORIGIN: "https://k.example",
  };
  it.each([
    [{}, /Nobody could sign in/],
    [{ RESEND_API_KEY: "re_x", MAIL_FROM: "Kompile <onboarding@resend.dev>" }, /MAIL_FROM/],
  ])("rejects %o", (extra, message) => expect(checkEnv({ ...base, ...extra }).join()).toMatch(message));

  it("offers email sign-up in production only when email works", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(isEmailConfigured()).toBe(false);
    vi.stubEnv("RESEND_API_KEY", "re_x");
    expect(isEmailConfigured()).toBe(true);
  });
});

describe("serving the site", () => {
  const dist = mkdtempSync(join(tmpdir(), "dist-"));
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "index.html"), "<!doctype html>the app");
  writeFileSync(join(dist, "assets/index-AbC12_x9.js"), "1");
  const app = express().use(serveSite(dist)).get("/api/v1/ping", (req, res) => res.json({ ok: 1 }));

  it("answers app pages with index.html, uncached, under the site's policy", async () => {
    const res = await request(app).get("/workspace/milestones");
    expect(res.text).toContain("the app");
    expect(res.headers["cache-control"]).toBe("no-cache");
    // Anything stricter stops the page from closing the LeetCode tab it opened.
    expect(res.headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    expect(res.headers["content-security-policy"]).toMatch(/script-src 'self';.*img-src 'self' https:/);
  });

  it("caches hashed files for good, and never answers a missing file with a page", async () => {
    expect((await request(app).get("/assets/index-AbC12_x9.js")).headers["cache-control"]).toMatch(/immutable/);
    expect((await request(app).get("/assets/index-OLDhash1.js")).status).toBe(404);
    const zipped = await request(app).get("/assets/index-AbC12_x9.js").set("Accept-Encoding", "gzip");
    expect(zipped.headers).toMatchObject({ "content-encoding": "gzip", "content-type": expect.stringMatching(/javascript/) });
    expect(zipped.text ?? String(zipped.body)).toBe("1");
    const plain = await request(app).get("/assets/index-AbC12_x9.js").set("Accept-Encoding", "identity");
    expect(plain.headers["content-encoding"]).toBeUndefined();
  });

  it("leaves the API alone", async () => {
    expect((await request(app).get("/api/v1/ping")).body).toEqual({ ok: 1 });
    expect((await request(app).get("/api/v1/nope")).status).toBe(404);
    expect((await request(app).post("/anything")).status).toBe(404);
  });
});

it("escapes what a student typed in emails and spreadsheets", () => {
  expect(renderEmail({ name: "<img src=x>", intro: "", button: "", link: "https://k", outro: "" }).html).not.toContain("<img");
  expect(toCsv(["a"], [["+1"], ["-2"], [-2], ["@x"], ['q"q'], [null]]).slice(1).split("\r\n")).toEqual(["a", "'+1", "'-2", "-2", "'@x", '"q""q"', "", ""]);
});

it("ships the sheet Milestone 3 asks for, with 150 different problems", () => {
  const [sheet] = JSON.parse(readFileSync(new URL("../../src/seeders/data/top-interview-150.json", import.meta.url)));
  const slugs = DEFAULT_MILESTONE_LEVELS.flatMap((l) => l.criteria.map((c) => c.sheetSlug)).filter(Boolean);
  expect(slugs).toEqual([sheet.slug]);
  const links = sheet.topics.flatMap((t) => t.questions.map((q) => q.links.leetcode));
  expect(new Set(links).size).toBe(150);
});
