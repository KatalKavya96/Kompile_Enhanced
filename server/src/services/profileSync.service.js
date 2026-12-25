import { PlatformProfile, User } from "../models/user.models.js";
import { fetchCodeforcesData } from "./codeforces.service.js";
import { fetchLeetcodeRawData } from "./leetcode.service.js";
import { transformLeetcodeResponse } from "../transformers/leetcode.transformer.js";
import { transformCodeforcesResponse } from "../transformers/codeforces.transformer.js";

import { recordLeetcodeSolves } from "./assignment.service.js";
import { badgeRank } from "../config/contestBadges.js";
import { sameHandle } from "../utils/handles.js";
import { isBusy } from "../utils/lane.js";

export const platformSyncers = {
  leetcode: { fetchRaw: fetchLeetcodeRawData, transform: transformLeetcodeResponse },
  codeforces: { fetchRaw: fetchCodeforcesData, transform: transformCodeforcesResponse },
};

export const getPlatformUsername = (user, platformName) => {
  const entry = user.connectedPlatforms?.find(
    (p) => p.platform?.toLowerCase() === platformName.toLowerCase(),
  );
  return entry?.username?.trim() || null;
};

// Remembers whether the site knows this username, so a typo can be told apart
// from an outage. Does nothing if the student has changed the username since.
const markNotFound = (userId, platform, username, since) =>
  User.updateOne(
    { _id: userId, connectedPlatforms: { $elemMatch: { platform, username, notFoundAt: since ? null : { $ne: null } } } },
    { $set: { "connectedPlatforms.$.notFoundAt": since } },
  );

// Fetches one platform and stores it. peakRating and peakBadge only ever rise
// for the same handle; a new handle starts from its own history. `inBackground` lets waiting
// students go first.
export async function syncPlatform({ userId, platform, username, fetchRaw, transform, inBackground = false }) {
  let transformed;
  try {
    const raw = await fetchRaw(username, { inBackground });
    transformed = transform(raw);
  } catch (err) {
    // We were told to wait, which says nothing about this student's account.
    if (isBusy(err)) throw err;
    await PlatformProfile.findOneAndUpdate(
      { userId, platform, handle: username },
      { $set: { syncStatus: "failed" } },
    );
    if (err.statusCode === 404) await markNotFound(userId, platform, username, new Date());
    throw err;
  }

  await markNotFound(userId, platform, username, null);
  const { peakRating, ...rest } = transformed;
  const existing = await PlatformProfile.findOne({ userId, platform }).select("handle contestBadge").lean();
  const isSameHandle = sameHandle(existing?.handle, username);
  const update = {
    $set: { handle: username, ...rest, lastSyncedAt: new Date(), syncStatus: "success" },
  };
  if (platform === "leetcode") {
    const seen = badgeRank(rest.contestBadge);
    // The saved badge counts too: it may be from before peakBadge existed.
    if (isSameHandle) update.$max = { peakBadge: Math.max(seen, badgeRank(existing.contestBadge)) };
    else update.$set.peakBadge = seen;
  }
  if (peakRating != null) {
    if (isSameHandle) update.$max = { ...update.$max, peakRating };
    else update.$set.peakRating = peakRating;
  } else if (!isSameHandle) {
    update.$set.peakRating = null;
  }

  const profile = await PlatformProfile.findOneAndUpdate({ userId, platform }, update, {
    upsert: true,
    returnDocument: "after",
  });
  if (platform === "leetcode") {
    await recordLeetcodeSolves(userId, username, transformed.recentAcSubmissions ?? []);
  }
  return profile;
}
