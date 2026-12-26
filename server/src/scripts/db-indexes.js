// Builds every model's indexes in the database. Production runs with
// autoIndex off, so run this after each deploy that adds an index:
//   npm run db:indexes            # show what's missing
//   npm run db:indexes -- --apply # build it
// Unique indexes (handle claims, awards, one open review per level) are
// what stop double-claims and double-awards, so don't skip this.
import "dotenv/config";
import mongoose from "mongoose";
import "../models/user.models.js";
import "../models/auditLog.models.js";
import "../models/handleClaim.models.js";
import "../models/jobLock.models.js";
import "../models/milestone.models.js";
import "../models/resource.models.js";
import "../models/roster.models.js";
import "../models/contestEvent.models.js";
import "../models/scoreSheet.models.js";
import "../models/siteSetting.models.js";
import "../models/sheet.models.js";
import "../models/sheetQuestion.models.js";
import "../models/sheetTopic.models.js";
import "../models/userSheetProgress.models.js";
import "../models/company.models.js";
import "../models/companyQuestion.models.js";
import "../models/userCompanyProgress.models.js";
import "../models/room.models.js";
import "../models/roomMember.models.js";
import "../models/roomContest.models.js";

export async function indexReport({ apply = false } = {}) {
  const report = [];
  for (const name of mongoose.modelNames().sort()) {
    const model = mongoose.model(name);
    const diff = await model.diffIndexes().catch(() => ({ toCreate: model.schema.indexes(), toDrop: [] }));
    const entry = {
      model: name,
      toCreate: diff.toCreate.map((i) => JSON.stringify(i.key ?? i[0] ?? i)),
      // Never dropped automatically: an unknown index may be in use.
      extraInDb: diff.toDrop,
    };
    if (apply && diff.toCreate.length) await model.createIndexes();
    report.push(entry);
  }
  return report.filter((r) => r.toCreate.length || r.extraInDb.length);
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGO_URL, { autoIndex: false });
  try {
    const report = await indexReport({ apply });
    console.log(report.length ? JSON.stringify(report, null, 2) : "All indexes are in place.");
    if (!apply && report.some((r) => r.toCreate.length)) console.log("Dry run. Re-run with --apply to build them.");
  } finally {
    await mongoose.disconnect();
  }
}
