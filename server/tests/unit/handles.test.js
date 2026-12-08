import { describe, expect, it } from "vitest";
import { applyHandle, graduationYearRange, normalizeHandle } from "../../src/utils/handles.js";
import { isGoogleAuthConfigured } from "../../src/config/passport.js";

describe("normalizeHandle", () => {
  it.each([
    ["leetcode", "  abc_D-1 ", "abc_D-1"],
    ["leetcode", "", ""],
    ["leetcode", undefined, ""],
    ["codeforces", "tourist.x", "tourist.x"],
  ])("%s %j → %j", (platform, input, out) => {
    expect(normalizeHandle(platform, input)).toBe(out);
  });

  it.each([
    ["leetcode", "has space"],
    ["leetcode", "a".repeat(31)],
    ["leetcode", "dot.name"],
    ["codeforces", "ab"],
    ["leetcode", 42],
    ["leetcode", ["a"]],
  ])("rejects %s %j", (platform, input) => {
    expect(() => normalizeHandle(platform, input)).toThrow();
  });
});

describe("applyHandle", () => {
  const user = () => ({ connectedPlatforms: [{ platform: "leetcode", username: "a", isVerified: true }] });

  it("reports no change for the same handle", () => {
    expect(applyHandle(user(), "leetcode", "a")).toBeNull();
  });

  it("changes a handle and clears verification", () => {
    const u = user();
    expect(applyHandle(u, "leetcode", "b")).toEqual({ before: "a", after: "b" });
    expect(u.connectedPlatforms[0]).toMatchObject({ username: "b", isVerified: false });
  });

  it("adds and removes", () => {
    const u = user();
    expect(applyHandle(u, "codeforces", "cf_1")).toEqual({ before: "", after: "cf_1" });
    expect(applyHandle(u, "codeforces", "")).toEqual({ before: "cf_1", after: "" });
    expect(u.connectedPlatforms.map((p) => p.platform)).toEqual(["leetcode"]);
  });
});

describe("graduationYearRange", () => {
  it("allows last year up to six years ahead", () => {
    expect(graduationYearRange(new Date("2026-12-08"))).toEqual({ min: 2025, max: 2032 });
  });
});

describe("isGoogleAuthConfigured", () => {
  it.each([
    [{}, false],
    [{ GOOGLE_CLIENT_ID: "id" }, false],
    [{ GOOGLE_CLIENT_ID: " ", GOOGLE_CLIENT_SECRET: "s" }, false],
    [{ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" }, true],
  ])("%j → %s", (env, expected) => {
    expect(isGoogleAuthConfigured(env)).toBe(expected);
  });
});
