import { User } from "../models/user.models.js";
import { AuditLog } from "../models/auditLog.models.js";
import { ContestEvent } from "../models/contestEvent.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { Sheet } from "../models/sheet.models.js";
import { nightlySyncState } from "../jobs/profileSync.job.js";
import { getMilestoneLevels } from "./milestone.service.js";
import { fetchLeetcodeOwnershipProfile } from "./leetcode.service.js";
import { isGoogleAuthConfigured } from "../config/passport.js";
import { isEmailConfigured } from "../utils/mail.js";

// What still stands between this deployment and real students. Runs on the
// server itself, because LeetCode may answer a laptop and refuse a data centre.
export async function systemChecks({ req, now = new Date() }) {
  const handle = req.user.connectedPlatforms?.find((p) => p.platform === "leetcode")?.username || "leetcode";
  const [admins, roster, contests, lastSync, syncState, levels, leetcodeError] = await Promise.all([
    User.countDocuments({ role: "admin" }),
    RosterEntry.estimatedDocumentCount(),
    ContestEvent.countDocuments({ start: { $gte: now } }),
    AuditLog.findOne({ action: "sync.nightly" }).sort({ at: -1 }).lean(),
    nightlySyncState(now),
    getMilestoneLevels(),
    // "User not found" is still an answer from LeetCode.
    fetchLeetcodeOwnershipProfile(handle).then(() => null, (e) => (e.statusCode === 404 ? null : e.message)),
  ]);
  const slugs = levels.flatMap((l) => l.criteria.filter((c) => c.sheetSlug).map((c) => c.sheetSlug));
  const ready = await Sheet.distinct("slug", { slug: { $in: slugs }, totalQuestions: { $gt: 0 } });
  const missing = slugs.filter((s) => !ready.includes(s));

  const google = isGoogleAuthConfigured();
  const email = isEmailConfigured();
  const run = lastSync?.after;
  const syncOk = ["ok", "running"].includes(syncState) && !run?.stopped;

  return [
    {
      name: "Sign-in",
      ok: google || email,
      detail: [google && "Google", email && "email and password"].filter(Boolean).join(", ") || "No sign-in method is set up",
    },
    { name: "LeetCode", ok: !leetcodeError, detail: leetcodeError || "This server can read LeetCode profiles" },
    {
      name: "Nightly sync",
      ok: syncOk,
      detail: lastSync
        ? `Last run ${lastSync.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}. Students: ${run.students}, failed: ${run.failed}${run.leetcodeNotFound ? ` (${run.leetcodeNotFound} with a LeetCode username that doesn't exist)` : ""}${run.stopped ? `. Stopped early: ${run.stopped}. It carries on by itself within the hour` : ""}`
        : "Hasn't run yet",
    },
    {
      name: "Milestone sheets",
      ok: !missing.length,
      detail: missing.length ? `Missing: ${missing.join(", ")}. Run npm run seed` : "Every sheet a milestone needs is loaded",
    },
    {
      name: "Student list",
      ok: roster > 0,
      detail: roster ? `${roster} students on the list` : "Upload it in the Students tab to see who hasn't joined",
    },
    {
      name: "Second admin",
      ok: admins > 1,
      detail: admins > 1 ? `${admins} admins` : "Admins can't review their own milestone, so add another one",
    },
    {
      name: "Contest calendar",
      ok: contests > 0,
      detail: contests ? `${contests} upcoming contests` : "No upcoming contests. The list is read from LeetCode when the server starts and every 6 hours",
    },
    {
      name: "Your IP address",
      ok: null,
      detail: `${req.ip}. If this isn't your own public address, change TRUST_PROXY_HOPS`,
    },
  ];
}
