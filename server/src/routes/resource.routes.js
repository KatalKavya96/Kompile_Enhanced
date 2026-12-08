import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireOnboarding } from "../middlewares/onboarding.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import { cacheFor } from "../middlewares/security.middleware.js";
import { listResources, createResource, updateResource, deleteResource } from "../controllers/resource.controller.js";

const router = Router();
// Newton OAs are for pod students, so the list needs a signed-in student.
router.get("/", verifyJWT, requireOnboarding, cacheFor(60, "private"), listResources);
router.post("/", verifyJWT, requireRole("admin"), createResource);
router.put("/:id", verifyJWT, requireRole("admin"), updateResource);
router.delete("/:id", verifyJWT, requireRole("admin"), deleteResource);

export default router;
