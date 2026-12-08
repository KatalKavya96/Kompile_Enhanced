import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { User, PlatformProfile } from "../models/user.models.js";
import { AuditLog } from "../models/auditLog.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { MilestoneAward, MilestoneSubmission, EventScore } from "../models/milestone.models.js";
import { evaluateUserMilestones } from "../services/milestone.service.js";
import { recordAudit } from "../utils/audit.js";
import { assertHandleAvailable, normalizeHandle } from "../utils/handles.js";

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toId = (v) => {
  if (typeof v !== "string" || !mongoose.isValidObjectId(v)) throw new ApiError(400, "Invalid id");
  return new mongoose.Types.ObjectId(v);
};

export const getOverview = asyncHandler(async (req, res) => {
  const [students, onboarded, verified, pending, awardsByLevel] = await Promise.all([
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "student", onboardingCompletedAt: { $ne: null } }),
    User.countDocuments({ role: "student", connectedPlatforms: { $elemMatch: { platform: "leetcode", isVerified: true } } }),
    MilestoneSubmission.countDocuments({ status: "pending" }),
    MilestoneAward.aggregate([{ $group: { _id: "$level", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
  ]);
  return res.status(200).json(
    new ApiResponse(200, {
      students,
      onboarded,
      verified,
      pendingReviews: pending,
      awardsByLevel: awardsByLevel.map((a) => ({ level: a._id, count: a.count })),
    }, "Overview"),
  );
});

// Paginated student table. Achieved milestone = number of awards, since
// awards can only be earned in order.
export const listStudents = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const match = { role: "student" };
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: "i" };
    match.$or = [{ username: rx }, { email: rx }, { fullname: rx }, { "connectedPlatforms.username": rx }];
  }
  if (req.query.verified === "true") match.connectedPlatforms = { $elemMatch: { platform: "leetcode", isVerified: true } };
  if (req.query.verified === "false") match.connectedPlatforms = { $not: { $elemMatch: { platform: "leetcode", isVerified: true } } };
  const year = Number.parseInt(req.query.year, 10);
  if (Number.isInteger(year)) match["education.graduationYear"] = year;

  const [total, rows] = await Promise.all([
    User.countDocuments(match),
    User.aggregate([
      { $match: match },
      { $sort: { createdAt: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      {
        $lookup: {
          from: PlatformProfile.collection.name,
          let: { uid: "$_id" },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ["$userId", "$$uid"] }, { $eq: ["$platform", "leetcode"] }] } } },
            { $project: { handle: 1, peakRating: 1, "stats.totalQuestions": 1, lastSyncedAt: 1 } },
          ],
          as: "lc",
        },
      },
      {
        $lookup: {
          from: MilestoneAward.collection.name,
          localField: "_id",
          foreignField: "userId",
          as: "awards",
        },
      },
      {
        $project: {
          username: 1,
          fullname: 1,
          email: 1,
          graduationYear: "$education.graduationYear",
          onboarded: { $ne: [{ $ifNull: ["$onboardingCompletedAt", null] }, null] },
          leetcode: {
            $first: {
              $filter: { input: { $ifNull: ["$connectedPlatforms", []] }, cond: { $eq: ["$$this.platform", "leetcode"] } },
            },
          },
          stats: { $first: "$lc" },
          actual: { $size: "$awards" },
        },
      },
    ]),
  ]);

  const students = rows.map((r) => ({
    _id: r._id,
    username: r.username,
    fullname: r.fullname || "",
    email: r.email,
    graduationYear: r.graduationYear ?? null,
    onboarded: r.onboarded,
    leetcode: r.leetcode ? { handle: r.leetcode.username, verified: Boolean(r.leetcode.isVerified) } : null,
    totalQuestions: r.stats?.stats?.totalQuestions ?? null,
    peakRating: r.stats?.peakRating ?? null,
    lastSyncedAt: r.stats?.lastSyncedAt ?? null,
    actual: r.actual,
  }));
  return res.status(200).json(new ApiResponse(200, { students, total, page, limit }, "Students"));
});

export const getStudent = asyncHandler(async (req, res) => {
  const id = toId(req.params.id);
  const user = await User.findById(id).select("username fullname email role education connectedPlatforms onboardingCompletedAt createdAt").lean();
  if (!user) throw new ApiError(404, "Student not found");
  const [evaluation, scores, submissions, audit] = await Promise.all([
    evaluateUserMilestones(user),
    EventScore.find({ userId: id }).populate("eventId", "title level kind heldAt maxScore").sort({ createdAt: -1 }).lean(),
    MilestoneSubmission.find({ userId: id }).sort({ createdAt: -1 }).limit(50).lean(),
    AuditLog.find({ targetId: id }).sort({ at: -1 }).limit(50).populate("actorId", "username").lean(),
  ]);
  return res.status(200).json(new ApiResponse(200, { user, evaluation, scores, submissions, audit }, "Student"));
});

// The only way to change a LeetCode handle after the first award. Needs a
// reason, resets verification, frees the old claim and is audited.
export const setStudentLeetcode = asyncHandler(async (req, res) => {
  const id = toId(req.params.id);
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
  if (reason.length < 5) throw new ApiError(400, "Give a reason for changing a student's LeetCode account");
  const handle = normalizeHandle("leetcode", req.body?.handle);
  if (!handle) throw new ApiError(400, "A LeetCode username is required");

  const user = await User.findById(id);
  if (!user) throw new ApiError(404, "Student not found");
  await assertHandleAvailable("leetcode", handle, user._id);
  const entry = user.connectedPlatforms.find((p) => p.platform === "leetcode");
  const before = entry?.username || null;
  if (before === handle) throw new ApiError(400, "That is already the student's LeetCode username");
  if (entry) {
    entry.username = handle;
    entry.isVerified = false;
    entry.verifiedAt = null;
  } else {
    user.connectedPlatforms.push({ platform: "leetcode", username: handle });
  }
  await user.save({ validateBeforeSave: false });
  await HandleClaim.deleteMany({ userId: user._id, platform: "leetcode" });
  await recordAudit({
    req,
    action: "handle.admin_change",
    targetType: "user",
    targetId: user._id,
    before: { platform: "leetcode", handle: before },
    after: { platform: "leetcode", handle, reason },
  });
  return res.status(200).json(new ApiResponse(200, { handle }, "LeetCode username changed; the student must verify again"));
});

// Newest first, cursor-paginated by time.
export const listAudit = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const filter = {};
  if (typeof req.query.action === "string" && /^[a-z._]{1,40}$/.test(req.query.action)) {
    filter.action = { $regex: `^${escapeRegex(req.query.action)}` };
  }
  if (req.query.targetId) filter.targetId = toId(req.query.targetId);
  if (req.query.before) {
    const d = new Date(req.query.before);
    if (Number.isNaN(d.getTime())) throw new ApiError(400, "Invalid cursor");
    filter.at = { $lt: d };
  }
  const rows = await AuditLog.find(filter).sort({ at: -1 }).limit(limit + 1).populate("actorId", "username").lean();
  const more = rows.length > limit;
  const entries = rows.slice(0, limit);
  return res.status(200).json(
    new ApiResponse(200, { entries, nextCursor: more ? entries.at(-1).at : null }, "Audit log"),
  );
});
