import { Router } from "express";
import {
  updateBasicInfo,
  getBasicInfo,
  getUserData,
  completeOnboarding,
} from "../controllers/user.controller.js";
import { validate } from "../middlewares/validator.middleware.js";
import { userUpdateBasicInfoValidator } from "../validators/index.js";
import { optionalJWT, verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { writeLimiter } from "../middlewares/security.middleware.js";
import { getUserStats } from "../controllers/platform.controller.js";

let router = Router();

// Onboarding itself must work before onboarding is complete.
router.route("/me/onboarding").patch(verifyJWT, writeLimiter, completeOnboarding);

router
  .route("/update-basic-info")
  .put(verifyJWT, requireOnboarding, writeLimiter, userUpdateBasicInfoValidator(), validate, updateBasicInfo);

router.route("/profile/:username").get(optionalJWT, getUserData);
router.route("/get-basic-info").get(verifyJWT, getBasicInfo);
router.route("/get-basic-info/:username").get(optionalJWT, getBasicInfo);
router.route("/stats").get(verifyJWT, requireOnboarding, getUserStats);

export default router;
