import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { verifyLimiter } from "../middlewares/security.middleware.js";
import { checkLeetcode, listAssignments, setProblemProgress } from "../controllers/assignment.controller.js";

const router = Router();
router.use(verifyJWT, requireOnboarding);
router.get("/", listAssignments);
router.post("/check", verifyLimiter, checkLeetcode);
router.put("/problems/:key", setProblemProgress);

export default router;
