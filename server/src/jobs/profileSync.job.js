import cron from "node-cron";
import crypto from "crypto";
import { User, PlatformProfile } from "../models/user.models.js";
import { acquireJobLock, releaseJobLock } from "../models/jobLock.models.js";
import { recomputeUserStats } from "../services/userStats.service.js";
import { platformSyncers, syncPlatform } from "../services/profileSync.service.js";
import { AuditLog } from "../models/auditLog.models.js";
import { recordAudit } from "../utils/audit.js";
import { sameHandle } from "../utils/handles.js";

const LOCK_NAME = "nightly-profile-sync";
const LOCK_TTL_MS = 3 * 60 * 60 * 1000;
const FRESH_FOR_MS = 20 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Re-syncs every onboarded student's connected profiles that weren't synced
// in the last 20 hours. Runs a few students at a time with a pause between
// batches so LeetCode doesn't rate-limit us. Only one server instance runs it.
export async function runNightlyProfileSync({
  now = new Date(),
  concurrency = Number(process.env.NIGHTLY_SYNC_CONCURRENCY || 3),
  pauseMs = Number(process.env.NIGHTLY_SYNC_PAUSE_MS ?? 1500),
} = {}) {
  const holder = crypto.randomUUID();
  if (!(await acquireJobLock(LOCK_NAME, holder, LOCK_TTL_MS, now))) {
    return { skippedLocked: true };
  }

  const summary = { students: 0, attempted: 0, fresh: 0, failed: 0 };
  try {
    const cursor = User.find({ onboardingCompletedAt: { $ne: null }, "connectedPlatforms.0": { $exists: true } })
      .select("_id connectedPlatforms")
      .lean()
      .cursor();

    let batch = [];
    const flush = async () => {
      await Promise.all(batch.map((user) => syncStudent(user, now, summary)));
      batch = [];
      if (pauseMs > 0) await sleep(pauseMs);
    };
    for await (const user of cursor) {
      summary.students += 1;
      batch.push(user);
      if (batch.length >= concurrency) await flush();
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
      await syncPlatform({ userId: user._id, platform, username, ...config });
      changed = true;
    } catch (err) {
      summary.failed += 1;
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

// A sleeping or restarting server misses the nightly run. If the last full run
// is more than a day old, do it now; students already synced are skipped.
export async function catchUpMissedSync({ now = new Date(), ...options } = {}) {
  const last = await AuditLog.findOne({ action: "sync.nightly" }).sort({ at: -1 }).select("at").lean();
  if (last && now - last.at < CATCH_UP_AFTER_MS) return null;
  return runNightlyProfileSync({ now, ...options });
}

// Waits a minute after start so the first visitors are served first.
export const scheduleSyncCatchUp = (delayMs = 60_000) => {
  if (process.env.NIGHTLY_SYNC === "off") return null;
  const timer = setTimeout(() => {
    catchUpMissedSync().catch((err) => console.error("Catch-up profile sync failed:", err));
  }, delayMs);
  timer.unref();
  return { stop: () => clearTimeout(timer) };
};
