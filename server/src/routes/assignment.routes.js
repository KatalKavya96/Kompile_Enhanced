import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { verifyLimiter } from "../middlewares/security.middleware.js";
import { checkLeetcode, getToday, listAssignments, setProblemProgress, setProblemRevision } from "../controllers/assignment.controller.js";

const router = Router();
router.use(verifyJWT, requireOnboarding);
router.get("/", listAssignments);
router.get("/today", getToday);
router.post("/check", verifyLimiter, checkLeetcode);
router.put("/problems/:key", setProblemProgress);
router.put("/problems/:key/revision", setProblemRevision);

export default router;
