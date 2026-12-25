import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { listLiveAnnouncements } from "../controllers/announcement.controller.js";

// Posting, editing and removing are in admin.routes.js.
const router = Router();
router.get("/", verifyJWT, requireOnboarding, listLiveAnnouncements);

export default router;
