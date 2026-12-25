import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import { PlatformProfile } from "../models/user.models.js";
import { sameHandle } from "../utils/handles.js";
import { isBusy } from "../utils/lane.js";
import { recomputeUserStats } from "../services/userStats.service.js";
import {
  platformSyncers as platforms,
  getPlatformUsername,
  syncPlatform,
} from "../services/profileSync.service.js";

export const syncLeetcodeProfile = asyncHandler(async (req, res) => {
  const { user } = req;
  const leetcodeUsername = getPlatformUsername(user, "leetcode");
  if (!leetcodeUsername) {
    throw new ApiError(400, "No LeetCode username connected for this user");
  }

  const profile = await syncPlatform({
    userId: user._id,
    platform: "leetcode",
    username: leetcodeUsername,
    ...platforms.leetcode,
  });
  await recomputeUserStats(user._id);
  return res
    .status(200)
    .json(new ApiResponse(200, profile, "LeetCode profile synced"));
});

export const syncCodeforcesProfile = asyncHandler(async (req, res) => {
  const { user } = req;
  const codeforcesUsername = getPlatformUsername(user, "codeforces");
  if (!codeforcesUsername) {
    throw new ApiError(400, "No Codeforces username connected for this user");
  }

  const profile = await syncPlatform({
    userId: user._id,
    platform: "codeforces",
    username: codeforcesUsername,
    ...platforms.codeforces,
  });
  await recomputeUserStats(user._id);
  return res
    .status(200)
    .json(new ApiResponse(200, profile, "Codeforces profile synced"));
});

const activeSyncs = new Map();
const noSyncNeeded = { attempted: 0, failed: 0, failedPlatforms: [] };
const platformNames = { leetcode: "LeetCode", codeforces: "Codeforces" };

async function syncConnectedProfiles(user, calendar) {
  const connected = Object.entries(platforms).flatMap(([platform, config]) => {
    const username = getPlatformUsername(user, platform);
    return username ? [{ userId: user._id, platform, username, ...config }] : [];
  });

  if (!connected.length && !calendar) {
    throw new ApiError(400, "No platforms connected for this user");
  }

  let due = connected;
  if (calendar && connected.length) {
    const now = new Date();
    const today = calendar.format(now);
    const previousAttempt = user.profileAutoSyncAttemptedAt;
    if (previousAttempt && calendar.format(previousAttempt) === today) return noSyncNeeded;

    // Reserve the daily attempt before calling upstream platforms, even if a sync later fails.
    const claim = await User.updateOne(
      { _id: user._id, profileAutoSyncAttemptedAt: previousAttempt ?? null },
      { $set: { profileAutoSyncAttemptedAt: now } },
    );
    if (!claim.matchedCount) return noSyncNeeded;

    const profiles = await PlatformProfile.find({
      userId: user._id,
      platform: { $in: connected.map(({ platform }) => platform) },
      syncStatus: "success",
    })
      .select("platform handle lastSyncedAt")
      .lean();
    due = connected.filter(({ platform, username }) => !profiles.some((profile) =>
      profile.platform === platform && sameHandle(profile.handle, username) &&
      profile.lastSyncedAt && calendar.format(profile.lastSyncedAt) === today,
    ));
  }

  if (!due.length) return noSyncNeeded;
  const results = await Promise.allSettled(due.map(syncPlatform));
  // The daily sync runs by itself, so a site being busy isn't worth an error: the
  // page shows the saved numbers and the nightly sync catches up.
  const failures = results.flatMap((result, index) => result.status === "rejected" && !(calendar && isBusy(result.reason))
    ? [{ platform: due[index].platform, reason: result.reason?.message }]
    : []);
  if (failures.length) {
    console.error("Some platform syncs failed:", failures);
  }
  await recomputeUserStats(user._id);
  return {
    attempted: due.length,
    failed: failures.length,
    failedPlatforms: failures.map(({ platform }) => platform),
  };
}

export const syncAllProfiles = asyncHandler(async (req, res) => {
  const { onlyIfDue, timeZone } = req.body ?? {};
  let calendar;
  if (onlyIfDue === true) {
    try {
      if (typeof timeZone !== "string" || !timeZone) throw new RangeError();
      calendar = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone });
    } catch {
      throw new ApiError(400, "A valid time zone is required for daily sync.");
    }
  }

  const user = await User.findById(req.user._id).select("connectedPlatforms profileAutoSyncAttemptedAt").lean();
  if (!user) throw new ApiError(404, "User not found");

  const key = String(user._id);
  let active = activeSyncs.get(key);
  // A manual sync must still refresh every platform after an automatic sync.
  while (!calendar && active?.automatic) {
    await active.promise.catch(() => {});
    active = activeSyncs.get(key);
  }

  if (!active) {
    active = {
      automatic: Boolean(calendar),
      promise: syncConnectedProfiles(user, calendar).finally(() => activeSyncs.delete(key)),
    };
    activeSyncs.set(key, active);
  }
  const result = await active.promise;
  const message = result.failed
    ? `Could not sync ${result.failedPlatforms.map((platform) => platformNames[platform]).join(", ")}. You can try again.`
    : result.attempted ? "All platform profiles synced successfully" : "No profile sync needed";

  return res.status(200).json(new ApiResponse(200, result, message));
});

export const getUserStats = asyncHandler(async (req, res) => {
  const username = req.params.username || req.query.username;
  const read = () => User.findOne(username ? { username } : { _id: req.user._id }).select("stats").lean();
  let user = await read();
  if (!user) throw new ApiError(404, "User not found");

  if (!user.stats?.lastSyncedAt) {
    await recomputeUserStats(user._id);
    user = await read();
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { stats: user.stats }, "User stats fetched"));
});

export const getSpecificPlatformData = asyncHandler(async (req, res) => {
  const { platform } = req.params;
  const username = req.params.username || req.query.username;

  const VALID_PLATFORMS = Object.keys(platforms);
  if (!VALID_PLATFORMS.includes(platform)) {
    throw new ApiError(
      400,
      `Invalid platform. Must be one of: ${VALID_PLATFORMS.join(", ")}`,
    );
  }

  const user = username
    ? await User.findOne({ username }).select("connectedPlatforms").lean()
    : req.user;
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const platformUsername = getPlatformUsername(user, platform);

  if (!platformUsername) {
    throw new ApiError(404, `No ${platform} username connected for this user.`);
  }

  let profile = await PlatformProfile.findOne({
    userId: user._id,
    platform,
  }).lean();

  // Only the signed-in owner may trigger a live sync. Public profile views read
  // stored data, so anonymous traffic can never make the server call LeetCode.
  const isOwner = req.user?._id && String(req.user._id) === String(user._id);

  if (
    isOwner &&
    req.query.cached !== "true" &&
    (!profile ||
      profile.syncStatus !== "success" ||
      !sameHandle(profile.handle, platformUsername) ||
      !profile.stats?.activeDays)
  ) {
    const config = platforms[platform];
    if (config) {
      try {
        profile = await syncPlatform({
          userId: user._id,
          platform,
          username: platformUsername,
          fetchRaw: config.fetchRaw,
          transform: config.transform,
        });
        await recomputeUserStats(user._id);
      } catch (err) {
        console.error(
          `Auto-sync failed for ${platform} (${platformUsername}):`,
          err?.message || err,
        );
      }
    }
  }

  if (!profile || !sameHandle(profile.handle, platformUsername) || (profile.syncStatus === "failed" && req.query.cached !== "true")) {
    throw new ApiError(
      404,
      `Failed to fetch ${platform} profile stats for username '${platformUsername}'.`,
    );
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { profile },
        `${platform} profile data fetched successfully`,
      ),
    );
});
