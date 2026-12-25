import { AuditLog } from "../models/auditLog.models.js";

const auditRow = ({ req, actorId, actorType, action, targetType, targetId, before, after }) => ({
  actorId: actorId ?? req?.user?._id ?? null,
  actorType: actorType ?? (req?.user ? "user" : "system"),
  action,
  targetType,
  targetId: targetId ?? null,
  before: before ?? null,
  after: after ?? null,
  ip: req?.ip ?? null,
});

// Writes one audit row. Awaited by callers on purpose: if the audit write
// fails, the request fails, so no sensitive change goes unrecorded.
export async function recordAudit(entry) {
  return AuditLog.create(auditRow(entry));
}

// The same for many changes at once, in one database call.
export async function recordAudits(req, entries) {
  if (entries.length) await AuditLog.insertMany(entries.map((entry) => auditRow({ req, ...entry })));
}
