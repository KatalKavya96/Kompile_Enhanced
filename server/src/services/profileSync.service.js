import { PlatformProfile } from "../models/user.models.js";
import { fetchCodeforcesData } from "./codeforces.service.js";
import { fetchLeetcodeRawData } from "./leetcode.service.js";
import { transformLeetcodeResponse } from "../transformers/leetcode.transformer.js";
import { transformCodeforcesResponse } from "../transformers/codeforces.transformer.js";

import { recordLeetcodeSolves } from "./assignment.service.js";
import { sameHandle } from "../utils/handles.js";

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

// Fetches one platform and stores it. peakRating only ever rises for the same
// handle; a new handle starts from its own history.
export async function syncPlatform({ userId, platform, username, fetchRaw, transform }) {
  let transformed;
  try {
    const raw = await fetchRaw(username);
    transformed = transform(raw);
  } catch (err) {
    await PlatformProfile.findOneAndUpdate(
      { userId, platform, handle: username },
      { $set: { syncStatus: "failed" } },
    );
    throw err;
  }

  const { peakRating, ...rest } = transformed;
  const existing = await PlatformProfile.findOne({ userId, platform }).select("handle").lean();
  const isSameHandle = sameHandle(existing?.handle, username);
  const update = {
    $set: { handle: username, ...rest, lastSyncedAt: new Date(), syncStatus: "success" },
  };
  if (peakRating != null) {
    if (isSameHandle) update.$max = { peakRating };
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
