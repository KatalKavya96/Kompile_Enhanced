import { describe, expect, it } from "vitest";
import { helpReasons } from "../../src/services/needsHelp.service.js";

const now = new Date("2026-12-25T10:00:00Z");
const ago = (days) => new Date(now - days * 24 * 60 * 60 * 1000);
const questions = { type: "questions_total", label: "150+ LeetCode questions", current: 128, target: 150, met: false };
const contest = { type: "event_score", label: "Newton M1 contest", current: 80, target: 70, met: true };

const reasons = ({ criteria = [], verified = true, notFoundAt = null, synced = ago(0), active = ago(1), ...rest } = {}) =>
  helpReasons({
    onboarded: true,
    handle: { username: "x", isVerified: verified, notFoundAt },
    evaluation: { nextLevel: 1, leetcode: { lastSyncedAt: synced }, levels: [{ level: 1, criteria }] },
    lastActiveAt: active,
    now,
    ...rest,
  });

describe("who needs help", () => {
  it("leaves out a student who is practising", () => expect(reasons()).toEqual({}));

  it("calls a student inactive from the seventh day", () => {
    expect(reasons({ active: ago(6.9) })).toEqual({});
    expect(reasons({ active: ago(7) })).toEqual({ inactive: { days: 7 } });
    expect(reasons({ active: null })).toEqual({ inactive: { days: null } });
  });

  it("never calls a student inactive when their numbers are missing or old", () => {
    expect(reasons({ synced: null, active: null })).toEqual({ notUpdating: { why: "never", days: null } });
    expect(reasons({ synced: ago(4), active: ago(30) })).toEqual({ notUpdating: { why: "stale", days: 4 } });
    expect(reasons({ notFoundAt: ago(1), active: ago(30) })).toEqual({ notUpdating: { why: "not_found", days: 0 } });
    // Synced two days ago, so only five quiet days are known.
    expect(reasons({ synced: ago(2), active: ago(7) })).toEqual({});
  });

  it("gives an unverified student that reason alone", () => {
    const quiet = { criteria: [contest, questions], active: ago(30) };
    expect(reasons({ ...quiet, verified: false })).toEqual({ unverified: "unverified" });
    expect(reasons({ ...quiet, verified: false, notFoundAt: ago(1) })).toEqual({ unverified: "not_found" });
    expect(reasons({ ...quiet, onboarded: false })).toEqual({ unverified: "setup" });
    expect(reasons({ ...quiet, handle: undefined })).toEqual({ unverified: "setup" });
  });

  it("finds exactly one missing requirement, alongside inactivity", () => {
    const oneAway = { level: 1, type: "questions_total", label: questions.label, current: 128, target: 150 };
    expect(reasons({ criteria: [contest, questions], active: ago(9) })).toEqual({ inactive: { days: 9 }, oneAway });
    expect(reasons({ criteria: [contest] })).toEqual({}); // ready to pass, listed under Students
    expect(reasons({ criteria: [{ ...contest, met: false }, questions] })).toEqual({});
    expect(reasons({ criteria: [contest, { ...questions, unavailable: true }] })).toEqual({});
    expect(reasons({ criteria: [] })).toEqual({}); // M5
  });
});
