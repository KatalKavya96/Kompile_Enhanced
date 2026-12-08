import { PlatformProfile } from "../models/user.models.js";
import { fetchCodeforcesData } from "./codeforces.service.js";
import { fetchLeetcodeRawData } from "./leetcode.service.js";
import { transformLeetcodeResponse } from "../transformers/leetcode.transformer.js";
import { transformCodeforcesResponse } from "../transformers/codeforces.transformer.js";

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
  const sameHandle = existing?.handle === username;
  const update = {
    $set: { handle: username, ...rest, lastSyncedAt: new Date(), syncStatus: "success" },
  };
  if (peakRating != null) {
    if (sameHandle) update.$max = { peakRating };
    else update.$set.peakRating = peakRating;
  } else if (!sameHandle) {
    update.$set.peakRating = null;
  }

  return PlatformProfile.findOneAndUpdate({ userId, platform }, update, {
    upsert: true,
    returnDocument: "after",
  });
}
