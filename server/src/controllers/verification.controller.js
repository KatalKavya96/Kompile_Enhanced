import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { fetchLeetcodeOwnershipProfile } from "../services/leetcode.service.js";
import { releaseUnprovenHandle } from "../services/handleRelease.service.js";
import { recordAudit } from "../utils/audit.js";
import {
  VERIFICATION_TTL_MS,
  generateVerificationCode,
  textContainsCode,
} from "../utils/verification.js";

const leetcodeEntry = (user) => user.connectedPlatforms.find((p) => p.platform === "leetcode");

// Step 1: give the student a one-time code to paste into the ReadMe of
// their LeetCode profile, which LeetCode's API calls aboutMe.
export const startLeetcodeVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeVerification");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) {
    return res
      .status(200)
      .json(new ApiResponse(200, { verified: true, handle: entry.username }, "Already verified"));
  }

  const pending = user.leetcodeVerification;
  const reuse = pending?.handle === entry.username && pending.expiresAt > new Date();
  const code = reuse ? pending.code : generateVerificationCode();
  const expiresAt = reuse ? pending.expiresAt : new Date(Date.now() + VERIFICATION_TTL_MS);
  if (!reuse) {
    user.leetcodeVerification = { code, handle: entry.username, expiresAt };
    await user.save({ validateBeforeSave: false });
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      { verified: false, handle: entry.username, code, expiresAt },
      "Put this code in the ReadMe of your LeetCode profile, save, then check.",
    ),
  );
});

// Step 2: read the LeetCode profile and look for the code. On success the
// handle is claimed in a collection with a unique index, so two students can
// never both verify the same LeetCode account.
export const checkLeetcodeVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeVerification");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) {
    return res
      .status(200)
      .json(new ApiResponse(200, { verified: true, handle: entry.username }, "Already verified"));
  }

  const pending = user.leetcodeVerification;
  if (!pending?.code || pending.handle !== entry.username) {
    throw new ApiError(400, "Start verification first to get your code");
  }
  if (pending.expiresAt <= new Date()) {
    throw new ApiError(410, "Your code expired. Start again to get a new one.");
  }

  const profile = await fetchLeetcodeOwnershipProfile(entry.username);
  if (profile.username.toLowerCase() !== entry.username.toLowerCase()) {
    throw new ApiError(404, "LeetCode user not found");
  }
  const found =
    textContainsCode(profile.aboutMe, pending.code) || textContainsCode(profile.realName, pending.code);
  if (!found) {
    throw new ApiError(
      422,
      "We couldn't find the code in your LeetCode ReadMe yet. Paste it there, save, and check again in a minute.",
    );
  }

  const handleKey = profile.username.toLowerCase();
  try {
    await HandleClaim.create({ platform: "leetcode", handleKey, handle: profile.username, userId: user._id });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const claim = await HandleClaim.findOne({ platform: "leetcode", handleKey }).lean();
    if (!claim || String(claim.userId) !== String(user._id)) {
      throw new ApiError(409, "This LeetCode account is already verified by another student");
    }
  }

  const now = new Date();
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      connectedPlatforms: { $elemMatch: { platform: "leetcode", username: entry.username } },
    },
    {
      $set: {
        "connectedPlatforms.$.isVerified": true,
        "connectedPlatforms.$.verifiedAt": now,
        "connectedPlatforms.$.username": profile.username,
      },
      $unset: { leetcodeVerification: "" },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    // The handle changed while we were checking; give the claim back.
    await HandleClaim.deleteOne({ platform: "leetcode", handleKey, userId: user._id });
    throw new ApiError(409, "Your LeetCode username changed. Start verification again.");
  }

  await recordAudit({
    req,
    action: "handle.verify",
    targetType: "user",
    targetId: user._id,
    after: { platform: "leetcode", handle: profile.username },
  });
  await releaseUnprovenHandle(req, profile.username, user._id);

  return res
    .status(200)
    .json(new ApiResponse(200, { verified: true, handle: profile.username }, "LeetCode account verified"));
});
