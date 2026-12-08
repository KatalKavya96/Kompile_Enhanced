import mongoose, { Schema } from "mongoose";

// Append-only record of sensitive changes: admin actions, role changes and
// platform handle changes. Rows are never updated or deleted by the app.
const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    // "user" for a signed-in request, "script" for CLI tools, "system" for jobs
    actorType: { type: String, enum: ["user", "script", "system"], default: "user" },
    action: { type: String, required: true, trim: true },
    targetType: { type: String, required: true, trim: true },
    targetId: { type: Schema.Types.ObjectId, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: null },
  },
  { timestamps: { createdAt: "at", updatedAt: false }, versionKey: false },
);

auditLogSchema.index({ at: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, at: -1 });
auditLogSchema.index({ actorId: 1, at: -1 });

const refuse = function () {
  throw new Error("Audit log entries are append-only");
};
for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  auditLogSchema.pre(op, refuse);
}
auditLogSchema.pre("save", function () {
  if (!this.isNew) throw new Error("Audit log entries are append-only");
});

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
