import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import {
  getOverview,
  listStudents,
  getStudent,
  setStudentLeetcode,
  listAudit,
  exportStudents,
  listNotJoined,
  listNeedsHelp,
  getDropOff,
  getListAccess,
  setListAccess,
  uploadRoster,
  removeFromRoster,
  getSystemChecks,
} from "../controllers/admin.controller.js";
import { downloadReportPdf, downloadReportSheet, getReport } from "../controllers/report.controller.js";
import { getAssignmentReport } from "../controllers/assignment.controller.js";
import {
  createAnnouncement,
  deleteAnnouncement,
  listAllAnnouncements,
  updateAnnouncement,
} from "../controllers/announcement.controller.js";

const router = Router();
router.use(verifyJWT, requireRole("admin"));
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/overview", getOverview);
router.get("/students", listStudents);
router.get("/students/export", exportStudents);
router.get("/students/not-joined", listNotJoined);
router.get("/students/needs-help", listNeedsHelp);
router.get("/students/drop-off", getDropOff);
router.get("/students/:id", getStudent);
router.put("/students/:id/leetcode", setStudentLeetcode);
router.get("/report", getReport);
router.get("/report.pdf", downloadReportPdf);
router.get("/report.xlsx", downloadReportSheet);
router.get("/assignments", getAssignmentReport);
router.route("/announcements").get(listAllAnnouncements).post(createAnnouncement);
router.route("/announcements/:id").patch(updateAnnouncement).delete(deleteAnnouncement);
router.route("/access").get(getListAccess).put(setListAccess);
router.put("/roster", uploadRoster);
router.delete("/roster/:email", removeFromRoster);
router.get("/setup", getSystemChecks);
router.get("/audit", listAudit);

export default router;
