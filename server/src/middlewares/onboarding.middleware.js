import { ApiError } from "../utils/api-error.js";

// Must run after verifyJWT. Students who haven't finished onboarding
// (graduation year + LeetCode username) get 403 with code
// ONBOARDING_REQUIRED, which the client turns into a redirect to /onboarding.
// Admins are exempt so an admin account never locks itself out.
export const requireOnboarding = (req, res, next) => {
  if (!req.user) throw new ApiError(401, "Unauthorized request");
  if (req.user.role === "admin" || req.user.onboardingCompletedAt) return next();
  const err = new ApiError(403, "Finish onboarding to continue.");
  err.code = "ONBOARDING_REQUIRED";
  throw err;
};
