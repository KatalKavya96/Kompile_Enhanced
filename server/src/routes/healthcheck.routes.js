import { Router } from "express";
import healthcheck, { nightly, readiness } from "../controllers/healthcheck.controller.js";

const router = Router();

router.route("/").get(healthcheck);
router.route("/ready").get(readiness);
router.route("/nightly").get(nightly);

export default router;
