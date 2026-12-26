import { Router } from "express";
import { verifyJWT, optionalJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import { cacheFor, submitLimiter } from "../middlewares/security.middleware.js";
import {
  listLevels,
  getMyMilestones,
  getMyProgress,
  getMyHome,
  getMyScores,
  submitNextLevel,
  getUserMilestones,
  createEvent,
  setPassMark,
  updateEvent,
  deleteEvent,
  listEvents,
  listEventResults,
  recordScores,
  listSubmissions,
  approveSubmission,
  awardStudent,
  rejectSubmission,
} from "../controllers/milestone.controller.js";
import { getScoreSheet, previewSheetSync, startSheetSync } from "../controllers/scoreSheet.controller.js";

export const milestoneRouter = Router();
milestoneRouter.get("/levels", cacheFor(300), listLevels);
// A shared computer must not keep one student's marks for the next.
milestoneRouter.use("/me", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
milestoneRouter.get("/me", verifyJWT, requireOnboarding, getMyMilestones);
milestoneRouter.get("/me/progress", verifyJWT, requireOnboarding, getMyProgress);
milestoneRouter.get("/me/home", verifyJWT, requireOnboarding, getMyHome);
milestoneRouter.get("/me/scores", verifyJWT, requireOnboarding, getMyScores);
milestoneRouter.post("/submit", verifyJWT, requireOnboarding, submitLimiter, submitNextLevel);
milestoneRouter.get("/user/:username", optionalJWT, getUserMilestones);

export const adminMilestoneRouter = Router();
adminMilestoneRouter.use(verifyJWT, requireRole("admin"), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
adminMilestoneRouter.patch("/levels/:level/pass-mark", setPassMark);
adminMilestoneRouter.route("/events").get(listEvents).post(createEvent);
adminMilestoneRouter.get("/sheet", getScoreSheet);
adminMilestoneRouter.post("/sheet/start", startSheetSync);
adminMilestoneRouter.post("/sheet/preview", previewSheetSync);
adminMilestoneRouter.post("/events/:eventId/scores", recordScores);
adminMilestoneRouter.route("/events/:eventId").patch(updateEvent).delete(deleteEvent);
adminMilestoneRouter.get("/events/:eventId/results", listEventResults);
adminMilestoneRouter.post("/students/:id/award", awardStudent);
adminMilestoneRouter.get("/submissions", listSubmissions);
adminMilestoneRouter.post("/submissions/:id/approve", approveSubmission);
adminMilestoneRouter.post("/submissions/:id/reject", rejectSubmission);
