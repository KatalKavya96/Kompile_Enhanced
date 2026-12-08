import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import {
  getOverview,
  listStudents,
  getStudent,
  setStudentLeetcode,
  listAudit,
} from "../controllers/admin.controller.js";

const router = Router();
router.use(verifyJWT, requireRole("admin"));
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/overview", getOverview);
router.get("/students", listStudents);
router.get("/students/:id", getStudent);
router.put("/students/:id/leetcode", setStudentLeetcode);
router.get("/audit", listAudit);

export default router;
