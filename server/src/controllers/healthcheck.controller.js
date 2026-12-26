import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { nightlySyncState } from "../jobs/profileSync.job.js";

// Liveness: the process is up.
const healthcheck = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json(new ApiResponse(200, { message: "Server is still running" }));
});

// Readiness: the database answers. Load balancers should route traffic only
// when this returns 200.
export const readiness = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");
  let db = false;
  if (mongoose.connection.readyState === 1) {
    try {
      await Promise.race([
        mongoose.connection.db.admin().ping(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2000)),
      ]);
      db = true;
    } catch {
      db = false;
    }
  }
  res.status(db ? 200 : 503).json(new ApiResponse(db ? 200 : 503, { db }, db ? "Ready" : "Database unavailable"));
});

// How the nightly LeetCode update is doing, in one word. Always 200, so a failed
// update never makes the host think the server is unhealthy.
export const nightly = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json(new ApiResponse(200, { state: await nightlySyncState() }));
});

export default healthcheck;
