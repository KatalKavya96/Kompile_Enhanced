import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User } from "../models/user.models.js";
import { recordAudit } from "../utils/audit.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { hasAnyAward } from "../services/milestone.service.js";
import {
  applyHandle,
  assertHandleAvailable,
  graduationYearRange,
  normalizeHandle,
} from "../utils/handles.js";

const PRIVATE_FIELDS =
  "-password -refreshToken -emailVerificationToken -emailVerificationExpiry -forgotPasswordToken -forgotPasswordExpiry";

// What anyone may see about a student. Email, role, sign-in details and
// onboarding state stay private to the student and admins.
const PUBLIC_FIELDS =
  "username fullname avatar bio country education connectedPlatforms.platform connectedPlatforms.username connectedPlatforms.isVerified stats createdAt";

function parseGraduationYear(value, { required }) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new ApiError(400, "Graduation year is required");
    return undefined;
  }
  const year = Number(value);
  const { min, max } = graduationYearRange();
  if (!Number.isInteger(year) || year < min || year > max) {
    throw new ApiError(400, `Graduation year must be between ${min} and ${max}`);
  }
  return year;
}

// Applies LeetCode / Codeforces handle changes with uniqueness checks and
// returns the audit entries to write once the user is saved.
async function applyHandleChanges(user, { leetcode, codeforces }, { leetcodeRequired }) {
  const changes = [];
  for (const [platform, raw] of [
    ["leetcode", leetcode],
    ["codeforces", codeforces],
  ]) {
    if (raw === undefined) continue;
    const handle = normalizeHandle(platform, raw);
    if (platform === "leetcode" && leetcodeRequired && !handle) {
      throw new ApiError(400, "LeetCode username is required");
    }
    await assertHandleAvailable(platform, handle, user._id);
    const current = user.connectedPlatforms.find((p) => p.platform === platform)?.username || "";
    // After the first milestone award the LeetCode account is locked, so a
    // student can't earn a level on one account and then switch to another.
    if (platform === "leetcode" && current && current !== handle && (await hasAnyAward(user._id))) {
      throw new ApiError(409, "Your LeetCode account is locked after your first milestone. Ask an admin to change it.");
    }
    const change = applyHandle(user, platform, handle);
    if (change) changes.push({ platform, ...change });
  }
  return changes;
}

async function auditHandleChanges(req, user, changes) {
  for (const { platform, before, after } of changes) {
    // A new handle needs its own proof of ownership; free the old claim.
    await HandleClaim.deleteMany({ userId: user._id, platform });
    await recordAudit({
      req,
      action: "handle.change",
      targetType: "user",
      targetId: user._id,
      before: { platform, handle: before || null },
      after: { platform, handle: after || null },
    });
  }
}

const completeOnboarding = asyncHandler(async (req, res) => {
  const { graduationYear, leetcodeUsername, codeforcesUsername } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, "User not found");

  const year = parseGraduationYear(graduationYear, { required: true });
  if (leetcodeUsername === undefined) throw new ApiError(400, "LeetCode username is required");
  const changes = await applyHandleChanges(
    user,
    { leetcode: leetcodeUsername, codeforces: codeforcesUsername },
    { leetcodeRequired: true },
  );

  if (!user.education) user.education = {};
  user.education.graduationYear = year;
  const firstTime = !user.onboardingCompletedAt;
  if (firstTime) user.onboardingCompletedAt = new Date();
  await user.save({ validateBeforeSave: false });

  await auditHandleChanges(req, user, changes);
  if (firstTime) {
    await recordAudit({
      req,
      action: "onboarding.complete",
      targetType: "user",
      targetId: user._id,
      after: { graduationYear: year },
    });
  }

  const updated = await User.findById(user._id).select(PRIVATE_FIELDS);
  return res.status(200).json(new ApiResponse(200, { user: updated }, "Onboarding complete"));
});

const updateBasicInfo = asyncHandler(async (req, res) => {
  const {
    firstName,
    lastName,
    bio,
    country,
    college,
    degree,
    branch,
    graduationYear,
    leetcodeUsername,
    leetcodeusername,
    codeforcesUsername,
    codeforcesusername,
  } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  if (firstName !== undefined)
    user.fullname = `${firstName} ${lastName || ""}`.trim();
  if (bio !== undefined) user.bio = bio;
  if (country !== undefined) user.country = country;

  //education
  if (!user.education) user.education = {};
  if (college !== undefined) user.education.institution = college;
  if (degree !== undefined) user.education.degree = degree;
  if (branch !== undefined) user.education.branch = branch;
  if (graduationYear !== undefined && graduationYear !== "") {
    user.education.graduationYear = parseGraduationYear(graduationYear, { required: true });
  }

  const changes = await applyHandleChanges(
    user,
    {
      leetcode: leetcodeUsername !== undefined ? leetcodeUsername : leetcodeusername,
      codeforces: codeforcesUsername !== undefined ? codeforcesUsername : codeforcesusername,
    },
    // Once onboarded, a student can change their LeetCode username but not remove it.
    { leetcodeRequired: Boolean(user.onboardingCompletedAt) },
  );

  await user.save({ validateBeforeSave: false });
  await auditHandleChanges(req, user, changes);

  const updatedUser = await User.findById(user._id).select(PRIVATE_FIELDS);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { user: updatedUser },
        "Basic info updated successfully",
      ),
    );
});

// The owner and admins get the full record; everyone else gets PUBLIC_FIELDS.
async function findProfile(username, viewer) {
  const user = await User.findOne({ username: String(username).toLowerCase() }).select(PRIVATE_FIELDS);
  if (!user) throw new ApiError(404, "User not found");
  const canSeePrivate =
    viewer && (String(viewer._id) === String(user._id) || viewer.role === "admin");
  if (canSeePrivate) return user;
  return User.findById(user._id).select(PUBLIC_FIELDS);
}

const getBasicInfo = asyncHandler(async (req, res) => {
  let user;
  if (req.params.username) {
    user = await findProfile(req.params.username, req.user);
  } else if (req.user?._id) {
    user = await User.findById(req.user._id).select(PRIVATE_FIELDS);
  }
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return res
    .status(200)
    .json(new ApiResponse(200, { user }, "Basic info fetched successfully"));
});

const getUserData = asyncHandler(async (req, res) => {
  const user = await findProfile(req.params.username, req.user);
  return res
    .status(200)
    .json(new ApiResponse(200, { user }, "User data fetched successfully"));
});

export { updateBasicInfo, getBasicInfo, getUserData, completeOnboarding };
