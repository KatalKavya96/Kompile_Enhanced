// Runs the nightly LeetCode/Codeforces sync now and waits for it, for a host
// whose own scheduler should start it. Students synced today are skipped.
import "../config/load-env.js";
import mongoose from "mongoose";
import connectDB from "../db/index.js";
import { runNightlyProfileSync } from "../jobs/profileSync.job.js";

try {
  await connectDB();
  const result = await runNightlyProfileSync();
  console.log(result.skippedLocked ? "Another sync is already running." : JSON.stringify(result));
} catch (error) {
  console.error("Profile sync failed:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
