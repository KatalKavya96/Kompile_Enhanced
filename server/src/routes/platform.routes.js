import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { syncLimiter, verifyLimiter, submissionCheckLimiter, cacheFor } from "../middlewares/security.middleware.js";
import {
  syncLeetcodeProfile,
  syncCodeforcesProfile,
  syncAllProfiles,
  getUserStats,
  getSpecificPlatformData,
} from "../controllers/platform.controller.js";
import {
  startLeetcodeVerification,
  checkLeetcodeVerification,
  startSubmissionCheck,
  checkSubmission,
} from "../controllers/verification.controller.js";

const router = Router();

router.route("/sync/leetcode").post(verifyJWT, requireOnboarding, syncLimiter, syncLeetcodeProfile);
router.route("/sync/codeforces").post(verifyJWT, requireOnboarding, syncLimiter, syncCodeforcesProfile);
router.route("/sync/all").post(verifyJWT, requireOnboarding, syncLimiter, syncAllProfiles);

router.route("/verify/leetcode/start").post(verifyJWT, requireOnboarding, verifyLimiter, startLeetcodeVerification);
router.route("/verify/leetcode/check").post(verifyJWT, requireOnboarding, verifyLimiter, checkLeetcodeVerification);
router.route("/verify/leetcode/submission/start").post(verifyJWT, requireOnboarding, verifyLimiter, startSubmissionCheck);
router.route("/verify/leetcode/submission/check").post(verifyJWT, requireOnboarding, submissionCheckLimiter, checkSubmission);

router.route("/stats").get(verifyJWT, requireOnboarding, getUserStats);
router.route("/stats/:username").get(cacheFor(60), getUserStats);

router.route("/:platform").get(verifyJWT, requireOnboarding, getSpecificPlatformData);
router.route("/:platform/:username").get(cacheFor(60), getSpecificPlatformData);

export default router;
