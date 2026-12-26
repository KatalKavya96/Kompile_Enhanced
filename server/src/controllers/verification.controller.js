import crypto from "node:crypto";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { verifyProblems } from "../config/verifyProblems.js";
import { fetchLeetcodeOwnershipProfile, fetchLeetcodeSubmissions } from "../services/leetcode.service.js";
import { releaseUnprovenHandle } from "../services/handleRelease.service.js";
import { recordAudit } from "../utils/audit.js";
import {
  SUBMISSION_TTL_MS,
  VERIFICATION_TTL_MS,
  generateVerificationCode,
  hasProvingSubmission,
  textContainsCode,
} from "../utils/verification.js";

const leetcodeEntry = (user) => user.connectedPlatforms.find((p) => p.platform === "leetcode");

const sendVerified = (res, handle, message = "LeetCode account verified") =>
  res.status(200).json(new ApiResponse(200, { verified: true, handle }, message));

// Marks a proven account as this student's. It is claimed in a collection with a
// unique index, so two students can never both verify the same LeetCode account.
async function claimAccount(req, userId, typedHandle, handle, method) {
  const handleKey = handle.toLowerCase();
  try {
    await HandleClaim.create({ platform: "leetcode", handleKey, handle, userId });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const claim = await HandleClaim.findOne({ platform: "leetcode", handleKey }).lean();
    if (!claim || String(claim.userId) !== String(userId)) {
      throw new ApiError(409, "This LeetCode account is already verified by another student");
    }
  }

  const now = new Date();
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      connectedPlatforms: { $elemMatch: { platform: "leetcode", username: typedHandle } },
    },
    {
      $set: {
        "connectedPlatforms.$.isVerified": true,
        "connectedPlatforms.$.verifiedAt": now,
        "connectedPlatforms.$.username": handle,
      },
      $unset: { leetcodeVerification: "", leetcodeSubmissionCheck: "" },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    // The handle changed while we were checking; give the claim back.
    await HandleClaim.deleteOne({ platform: "leetcode", handleKey, userId });
    throw new ApiError(409, "Your LeetCode username changed. Start verification again.");
  }

  await recordAudit({
    req,
    action: "handle.verify",
    targetType: "user",
    targetId: userId,
    after: { platform: "leetcode", handle, method },
  });
  await releaseUnprovenHandle(req, handle, userId);
}

// Step 1: give the student a one-time code to paste into the ReadMe of
// their LeetCode profile, which LeetCode's API calls aboutMe.
export const startLeetcodeVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeVerification");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) return sendVerified(res, entry.username, "Already verified");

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

// Step 2: read the LeetCode profile and look for the code.
export const checkLeetcodeVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeVerification");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) return sendVerified(res, entry.username, "Already verified");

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

  await claimAccount(req, user._id, entry.username, profile.username, "readme");
  return sendVerified(res, profile.username);
});

// The quicker way. Step 1: pick a problem for the student to submit on. While a
// pick is still running it is kept, so nobody can ask again and again until they
// get a problem that another student is about to submit on.
export const startSubmissionCheck = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeSubmissionCheck");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) return sendVerified(res, entry.username, "Already verified");

  let pending = user.leetcodeSubmissionCheck;
  const resumed = pending?.handle === entry.username && pending.expiresAt > new Date();
  if (!resumed) {
    const now = Date.now();
    pending = {
      problem: verifyProblems[crypto.randomInt(verifyProblems.length)].slug,
      handle: entry.username,
      startedAt: new Date(now),
      expiresAt: new Date(now + SUBMISSION_TTL_MS),
    };
    user.leetcodeSubmissionCheck = pending;
    await user.save({ validateBeforeSave: false });
  }

  const { slug, title } = verifyProblems.find((p) => p.slug === pending.problem) ?? { slug: pending.problem, title: pending.problem };
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        verified: false,
        handle: entry.username,
        problem: { title, url: `https://leetcode.com/problems/${slug}/` },
        expiresAt: pending.expiresAt,
        resumed,
      },
      "Submit anything on this problem to verify your account.",
    ),
  );
});

// Step 2, called every few seconds while the student is on LeetCode: "not yet"
// is a normal answer. The time limit is checked last, so a submission made in
// time still counts when the student comes back late.
export const checkSubmission = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+leetcodeSubmissionCheck");
  const entry = leetcodeEntry(user);
  if (!entry) throw new ApiError(400, "Add your LeetCode username first");
  if (entry.isVerified) return sendVerified(res, entry.username, "Already verified");

  const pending = user.leetcodeSubmissionCheck;
  if (!pending?.problem || pending.handle !== entry.username) {
    throw new ApiError(400, "Start verification first to get your problem");
  }

  const { username, submissions } = await fetchLeetcodeSubmissions(entry.username);
  if (!hasProvingSubmission(submissions, pending)) {
    if (pending.expiresAt <= new Date()) throw new ApiError(410, "Time ran out. Start again to get a new problem.");
    return res.status(200).json(new ApiResponse(200, { verified: false }, "No submission yet"));
  }

  await claimAccount(req, user._id, entry.username, username, "submission");
  return sendVerified(res, username);
});
