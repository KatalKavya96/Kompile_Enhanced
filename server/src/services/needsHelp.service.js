import { onlyAllowed } from "./listAccess.service.js";
import { findStudents, studentFacts } from "./studentProgress.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
export const INACTIVE_AFTER_DAYS = 7;
// The sync runs every night, so data older than this means it keeps failing.
export const STALE_AFTER_DAYS = 3;

const daysBetween = (from, to) => Math.floor((to - from) / DAY_MS);

// Only a verified account with fresh numbers can be called inactive. Everyone
// else we can't judge gets the reason we can't, never "inactive".
//
// Returns only the reasons that apply:
//   unverified: "setup" | "not_found" | "unverified"
//   notUpdating: { why: "not_found" | "never" | "stale", days }
//   inactive: { days }   up to the last sync; null when no activity is visible
//   oneAway: { level, type, label, current, target }
export function helpReasons({ onboarded, handle, evaluation, lastActiveAt, now = new Date() }) {
  if (!onboarded || !handle) return { unverified: "setup" };
  if (!handle.isVerified) return { unverified: handle.notFoundAt ? "not_found" : "unverified" };

  const { lastSyncedAt } = evaluation.leetcode;
  if (!lastSyncedAt) return { notUpdating: { why: handle.notFoundAt ? "not_found" : "never", days: null } };

  const reasons = {};
  const syncAge = daysBetween(lastSyncedAt, now);
  if (handle.notFoundAt) reasons.notUpdating = { why: "not_found", days: syncAge };
  else if (syncAge >= STALE_AFTER_DAYS) reasons.notUpdating = { why: "stale", days: syncAge };
  else {
    const days = lastActiveAt ? daysBetween(lastActiveAt, lastSyncedAt) : null;
    if (days === null || days >= INACTIVE_AFTER_DAYS) reasons.inactive = { days };
  }

  const next = evaluation.levels.find((l) => l.level === evaluation.nextLevel);
  const missing = next?.criteria.filter((c) => !c.met) ?? [];
  if (missing.length === 1 && !missing[0].unavailable) {
    const [{ type, label, current, target }] = missing;
    reasons.oneAway = { level: next.level, type, label, current, target };
  }
  return reasons;
}

export async function studentsNeedingHelp(now = new Date()) {
  const facts = await studentFacts(await findStudents(await onlyAllowed({ role: "student" })));
  const students = facts.flatMap(({ user, evaluation, lc, onRoster, handle }) => {
    const reasons = helpReasons({
      onboarded: Boolean(user.onboardingCompletedAt),
      handle,
      evaluation,
      lastActiveAt: lc?.lastActiveAt,
      now,
    });
    if (!Object.keys(reasons).length) return [];
    return {
      _id: user._id,
      name: user.fullname || onRoster?.fullname || user.username,
      email: user.email,
      group: onRoster?.group || "",
      graduationYear: user.education?.graduationYear ?? onRoster?.graduationYear ?? null,
      actual: evaluation.actual,
      leetcode: handle?.username ?? null,
      joinedAt: user.createdAt,
      reasons,
    };
  });
  return { inactiveAfterDays: INACTIVE_AFTER_DAYS, students };
}
