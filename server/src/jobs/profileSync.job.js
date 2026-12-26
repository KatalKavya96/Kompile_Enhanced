import cron from "node-cron";
import crypto from "crypto";
import { User, PlatformProfile } from "../models/user.models.js";
import { JobLock, acquireJobLock, extendJobLock, releaseJobLock } from "../models/jobLock.models.js";
import { recomputeUserStats } from "../services/userStats.service.js";
import { platformSyncers, syncPlatform } from "../services/profileSync.service.js";
import { AuditLog } from "../models/auditLog.models.js";
import { recordAudit } from "../utils/audit.js";
import { sameHandle } from "../utils/handles.js";
import { isBusy } from "../utils/lane.js";

const LOCK_NAME = "nightly-profile-sync";
// Extended after every batch. If the server dies halfway, another run can carry
// on once this has passed.
const LOCK_TTL_MS = 10 * 60 * 1000;
const FRESH_FOR_MS = 20 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Re-syncs every onboarded student's connected profiles that weren't synced
// in the last 20 hours. Runs a few students at a time with a pause between
// batches so LeetCode doesn't rate-limit us. Only one server instance runs it.
// If LeetCode refuses us anyway, the run stops there (summary.stopped) and the
// next check carries on with the students that are left.
export async function runNightlyProfileSync({
  now = new Date(),
  concurrency = Number(process.env.NIGHTLY_SYNC_CONCURRENCY || 3),
  pauseMs = Number(process.env.NIGHTLY_SYNC_PAUSE_MS ?? 1500),
} = {}) {
  const holder = crypto.randomUUID();
  if (!(await acquireJobLock(LOCK_NAME, holder, LOCK_TTL_MS, now))) {
    return { skippedLocked: true };
  }

  const summary = { students: 0, attempted: 0, fresh: 0, failed: 0, notFound: 0 };
  try {
    const cursor = User.find({ onboardingCompletedAt: { $ne: null }, "connectedPlatforms.0": { $exists: true } })
      .select("_id connectedPlatforms")
      .lean()
      .cursor();

    let batch = [];
    const flush = async () => {
      await Promise.all(batch.map((user) => syncStudent(user, now, summary)));
      batch = [];
      await extendJobLock(LOCK_NAME, holder, LOCK_TTL_MS);
      if (pauseMs > 0) await sleep(pauseMs);
    };
    for await (const user of cursor) {
      summary.students += 1;
      batch.push(user);
      if (batch.length >= concurrency) await flush();
      if (summary.stopped) break;
    }
    if (batch.length) await flush();

    await recordAudit({ actorType: "system", action: "sync.nightly", targetType: "job", after: summary });
    return summary;
  } finally {
    await releaseJobLock(LOCK_NAME, holder);
  }
}

async function syncStudent(user, now, summary) {
  let changed = false;
  for (const { platform, username } of user.connectedPlatforms) {
    const config = platformSyncers[platform];
    if (!config || !username) continue;
    const profile = await PlatformProfile.findOne({ userId: user._id, platform })
      .select("handle lastSyncedAt syncStatus")
      .lean();
    if (
      sameHandle(profile?.handle, username) &&
      profile.syncStatus === "success" &&
      profile.lastSyncedAt &&
      now - profile.lastSyncedAt < FRESH_FOR_MS
    ) {
      summary.fresh += 1;
      continue;
    }
    summary.attempted += 1;
    try {
      await syncPlatform({ userId: user._id, platform, username, ...config, inBackground: true });
      changed = true;
    } catch (err) {
      summary.failed += 1;
      if (err?.statusCode === 404) summary.notFound += 1;
      if (isBusy(err) && platform === "leetcode") summary.stopped = "LeetCode asked us to slow down";
      console.error(`Nightly sync failed for ${platform}/${username}:`, err?.message || err);
    }
  }
  if (changed) await recomputeUserStats(user._id);
}

export const scheduleNightlyProfileSync = () => {
  if (process.env.NIGHTLY_SYNC === "off") return null;
  // 03:00 India time by default.
  const expr = process.env.NIGHTLY_SYNC_CRON || "0 3 * * *";
  return cron.schedule(
    expr,
    () => {
      runNightlyProfileSync().catch((err) => console.error("Nightly profile sync failed:", err));
    },
    { timezone: process.env.NIGHTLY_SYNC_TZ || "Asia/Kolkata" },
  );
};

const CATCH_UP_AFTER_MS = 26 * 60 * 60 * 1000;
const CATCH_UP_EVERY_MS = 30 * 60 * 1000;

// A sleeping or restarting server misses the nightly run or loses it halfway. If
// the last full run is more than a day old, do it now; students already synced
// are skipped.
export async function catchUpMissedSync({ now = new Date(), ...options } = {}) {
  const last = await AuditLog.findOne({ action: "sync.nightly", "after.stopped": { $exists: false } }).sort({ at: -1 }).select("at").lean();
  if (last && now - last.at < CATCH_UP_AFTER_MS) return null;
  return runNightlyProfileSync({ now, ...options });
}

// Waits a minute after start so the first visitors are served first, then keeps
// checking, because the first try can find a crashed run's lock still held.
export const scheduleSyncCatchUp = (delayMs = 60_000) => {
  if (process.env.NIGHTLY_SYNC === "off") return null;
  let timer;
  const checkIn = (ms) => {
    timer = setTimeout(async () => {
      await catchUpMissedSync().catch((err) => console.error("Catch-up profile sync failed:", err));
      checkIn(CATCH_UP_EVERY_MS);
    }, ms);
    timer.unref();
  };
  checkIn(delayMs);
  return { stop: () => clearTimeout(timer) };
};

const LATE_AFTER_MS = 36 * 60 * 60 * 1000;
const STUCK_AFTER_MS = 48 * 60 * 60 * 1000;

// For the watcher outside this server (scripts/site-watch.mjs), so it has to
// stay quiet unless something is broken for the whole batch. A few mistyped
// usernames fail every night and don't count, unless most are "not found".
export async function nightlySyncState(now = new Date()) {
  const last = await AuditLog.findOne({ action: "sync.nightly", "after.stopped": { $exists: false } }).sort({ at: -1 }).lean();
  const age = last ? now - last.at : Infinity;
  if (age > LATE_AFTER_MS) {
    // A run that keeps dying halfway also holds the lock, so this excuse ends.
    const running = age < STUCK_AFTER_MS && (await JobLock.exists({ _id: LOCK_NAME, lockedUntil: { $gt: now } }));
    return running ? "running" : "late";
  }
  const { students, failed, notFound = 0 } = last.after;
  const refused = failed - notFound;
  const failing = (refused >= 3 && refused > students * 0.2) || (notFound >= 3 && notFound > students * 0.5);
  return failing ? "failing" : "ok";
}
