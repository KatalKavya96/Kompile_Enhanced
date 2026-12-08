import { AuditLog } from "../models/auditLog.models.js";

// Writes one audit row. Awaited by callers on purpose: if the audit write
// fails, the request fails, so no sensitive change goes unrecorded.
export async function recordAudit({ req, actorId, actorType, action, targetType, targetId, before, after }) {
  return AuditLog.create({
    actorId: actorId ?? req?.user?._id ?? null,
    actorType: actorType ?? (req?.user ? "user" : "system"),
    action,
    targetType,
    targetId: targetId ?? null,
    before: before ?? null,
    after: after ?? null,
    ip: req?.ip ?? null,
  });
}
