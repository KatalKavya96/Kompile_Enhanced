import "dotenv/config";
import mongoose from "mongoose";
import { HandleClaim } from "../models/handleClaim.models.js";

// Phase 2: builds the unique index behind HandleClaim and lists LeetCode or
// Codeforces handles that more than one student has linked (possible before
// Phase 1). Those students can't both verify, so an admin should sort them out.
// Dry run by default; pass --apply to build the indexes.
//   node src/migrations/2026-12-phase2-handle-claims.js
//   node src/migrations/2026-12-phase2-handle-claims.js --apply
export async function runPhase2Migration(db, { apply = false } = {}) {
  const duplicates = await db
    .collection("users")
    .aggregate([
      { $sort: { _id: 1 } },
      { $unwind: "$connectedPlatforms" },
      {
        $group: {
          _id: { platform: "$connectedPlatforms.platform", handle: { $toLower: "$connectedPlatforms.username" } },
          usernames: { $push: "$username" },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $sort: { "_id.platform": 1, "_id.handle": 1 } },
    ])
    .toArray();

  if (apply) await HandleClaim.syncIndexes();
  return {
    duplicateHandles: duplicates.map((d) => ({ platform: d._id.platform, handle: d._id.handle, students: d.usernames })),
    indexesBuilt: apply,
  };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGO_URL);
  try {
    console.log(JSON.stringify(await runPhase2Migration(mongoose.connection.db, { apply }), null, 2));
    if (!apply) console.log("Dry run only. Re-run with --apply to build indexes.");
  } finally {
    await mongoose.disconnect();
  }
}
