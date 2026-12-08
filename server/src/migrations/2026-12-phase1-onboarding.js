// Phase 1: marks existing students as onboarded when they already have a
// graduation year and a LeetCode username, so they aren't sent back through
// onboarding. Everyone else is asked on their next login. Idempotent.
// Dry run by default; pass --apply to write.
//
//   node src/migrations/2026-12-phase1-onboarding.js          # dry run
//   node src/migrations/2026-12-phase1-onboarding.js --apply  # write
import "dotenv/config";
import mongoose from "mongoose";

export async function runPhase1Migration(db, { apply = false } = {}) {
  const users = db.collection("users");
  const notOnboarded = {
    $or: [{ onboardingCompletedAt: { $exists: false } }, { onboardingCompletedAt: null }],
  };
  const ready = {
    ...notOnboarded,
    "education.graduationYear": { $type: "number" },
    connectedPlatforms: { $elemMatch: { platform: "leetcode", username: { $nin: ["", null] } } },
  };
  const report = {
    alreadyOnboarded: await users.countDocuments({ onboardingCompletedAt: { $type: "date" } }),
    toMarkOnboarded: await users.countDocuments(ready),
    willBeAskedOnNextLogin: 0,
    applied: apply,
  };
  report.willBeAskedOnNextLogin = (await users.countDocuments(notOnboarded)) - report.toMarkOnboarded;
  if (apply) await users.updateMany(ready, { $set: { onboardingCompletedAt: new Date() } });
  return report;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGO_URL);
  try {
    console.log(JSON.stringify(await runPhase1Migration(mongoose.connection.db, { apply }), null, 2));
    if (!apply) console.log("Dry run only. Re-run with --apply to write.");
  } finally {
    await mongoose.disconnect();
  }
}
