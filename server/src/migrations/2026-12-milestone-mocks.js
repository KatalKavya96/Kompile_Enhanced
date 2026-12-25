import "dotenv/config";
import mongoose from "mongoose";
import { DEFAULT_MILESTONE_LEVELS } from "../config/milestoneDefaults.js";

// Levels are copied into the database once, so a database seeded before
// 22 Dec 2026 still has the old Newton checks: a contest for M2 and only a
// contest for M3. The benchmarks ask for an AI mock at M2 and a contest plus an
// AI mock at M3. A level an admin has changed since is left alone and reported.
// Awards are never touched. Dry run by default; pass --apply to write.
//   node src/migrations/2026-12-milestone-mocks.js
//   node src/migrations/2026-12-milestone-mocks.js --apply
export async function runMilestoneMocksMigration(db, { apply = false } = {}) {
  const levels = db.collection("milestonelevels");
  const result = { updated: [], upToDate: [], changedByAdmin: [], applied: apply };

  for (const { level, criteria } of DEFAULT_MILESTONE_LEVELS.filter((l) => l.level === 2 || l.level === 3)) {
    const stored = await levels.findOne({ level });
    if (!stored) continue; // an empty database gets the new levels on first use
    const kinds = stored.criteria.filter((c) => c.type === "event_score").map((c) => c.eventKind);
    if (kinds.includes("mock")) {
      result.upToDate.push(level);
    } else if (kinds.length === 1 && stored.criteria.length === 3) {
      const kept = stored.criteria.filter((c) => c.type !== "event_score");
      const checks = criteria.filter((c) => c.type === "event_score");
      if (apply) await levels.updateOne({ _id: stored._id }, { $set: { criteria: [...kept, ...checks] } });
      result.updated.push(level);
    } else {
      result.changedByAdmin.push(level);
    }
  }
  return result;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGO_URL);
  try {
    console.log(JSON.stringify(await runMilestoneMocksMigration(mongoose.connection.db, { apply }), null, 2));
    if (!apply) console.log("Dry run only. Re-run with --apply to write.");
  } finally {
    await mongoose.disconnect();
  }
}
