import { Router } from "express";
import {
  leaderboardQueryValidator,
  roomLeaderboardValidator,
} from "../validators/index.js";
import { validate } from "../middlewares/validator.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { cacheFor } from "../middlewares/security.middleware.js";
import {
  getGlobalLeaderboard,
  getRoomLeaderboard,
} from "../controllers/leaderboard.controller.js";
import { getPodRankings } from "../controllers/rankings.controller.js";

const router = Router();

router
  .route("/leaderboard")
  .get(verifyJWT, requireOnboarding, cacheFor(60, "private"), leaderboardQueryValidator(), validate, getGlobalLeaderboard);

// Pod leaderboards: verified accounts only; global, by batch and by milestone.
router.get("/pod", verifyJWT, requireOnboarding, cacheFor(30, "private"), getPodRankings);

router
  .route("/rooms/:roomId/leaderboard")
  .get(verifyJWT, requireOnboarding, cacheFor(30, "private"), roomLeaderboardValidator(), validate, getRoomLeaderboard);

export default router;
