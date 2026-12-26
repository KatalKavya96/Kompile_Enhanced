import mongoose, { Schema } from "mongoose";
import { CONTEST_BADGES } from "../config/contestBadges.js";

// ---- Levels -------------------------------------------------------------
// Each level lists criteria. "predicted" criteria come from verified LeetCode
// data or self-ticked sheets and decide the predicted milestone (eligibility
// for that level's Newton validation). "validation" criteria are Newton
// contest/mock scores entered by admins, or an "admin_check" the site can't see,
// which the approving admin confirms. An admin approval then turns a fully-met
// level into a permanent award.
const criterionSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["questions_total", "peak_rating", "sheet_complete", "contest_badge", "event_score", "admin_check"],
      required: true,
    },
    stage: { type: String, enum: ["predicted", "validation"], required: true },
    min: { type: Number }, // questions_total, peak_rating
    sheetSlug: { type: String }, // sheet_complete
    badge: { type: String, enum: CONTEST_BADGES }, // contest_badge
    eventKind: { type: String, enum: ["contest", "mock"] }, // event_score
    minPercent: { type: Number, min: 0, max: 100 }, // event_score
    label: { type: String, trim: true },
  },
  { _id: false },
);

const milestoneLevelSchema = new Schema(
  {
    level: { type: Number, required: true, unique: true, min: 1 },
    name: { type: String, required: true, trim: true },
    color: { type: String, default: "#f97316" },
    criteria: { type: [criterionSchema], default: [] },
  },
  { timestamps: true },
);
export const MilestoneLevel = mongoose.model("MilestoneLevel", milestoneLevelSchema);

// ---- Newton events and scores ------------------------------------------
// An OA mock ("oa") belongs to no milestone, so its level is null. No criterion
// can ask for that kind, which is what keeps it from counting towards one.
const levelUnlessOa = { type: Number, min: 1, default: null, required: function () { return this.kind !== "oa"; } };
const milestoneEventSchema = new Schema(
  {
    level: levelUnlessOa,
    kind: { type: String, enum: ["contest", "mock", "oa"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    heldAt: { type: Date, default: null }, // null while the date isn't confirmed
    // False while more scores may still come, so a student without one is told
    // it is still to be updated.
    resultsFinal: { type: Boolean, default: false },
    maxScore: { type: Number, required: true, min: 1 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
milestoneEventSchema.index({ level: 1, kind: 1, heldAt: -1 });
export const MilestoneEvent = mongoose.model("MilestoneEvent", milestoneEventSchema);

// Only an attempt made in person counts: a score from home is shown but never
// counts towards a pass, the highest or the average, and neither does an
// absence, which is stored with a score of 0. Rows from before this field have
// none and count.
const attendance = { type: String, enum: ["present", "home", "absent"], default: "present" };
export const NOT_COUNTED = ["home", "absent"];
export const counts = (row) => !NOT_COUNTED.includes(row.attendance);

// One row per student per event. A retest is a new event, and the best
// percentage across a level's events is what counts.
const eventScoreSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "MilestoneEvent", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    level: levelUnlessOa,
    kind: { type: String, enum: ["contest", "mock", "oa"], required: true },
    score: { type: Number, required: true, min: 0 },
    percent: { type: Number, required: true, min: 0, max: 100 },
    attendance,
    enteredBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
eventScoreSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventScoreSchema.index({ userId: 1, level: 1, kind: 1, percent: -1 });
export const EventScore = mongoose.model("EventScore", eventScoreSchema);

// A score for someone who has no account yet, kept by college email. It turns
// into an EventScore when that student signs in.
const heldScoreSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "MilestoneEvent", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    score: { type: Number, required: true, min: 0 },
    attendance,
    enteredBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
heldScoreSchema.index({ eventId: 1, email: 1 }, { unique: true });
heldScoreSchema.index({ email: 1 });
export const HeldScore = mongoose.model("HeldScore", heldScoreSchema);

// ---- Submissions and awards --------------------------------------------
const milestoneSubmissionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    level: { type: Number, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    snapshot: { type: Schema.Types.Mixed }, // evaluation when submitted
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);
// At most one open submission per student per level, enforced by MongoDB.
milestoneSubmissionSchema.index(
  { userId: 1, level: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);
milestoneSubmissionSchema.index({ status: 1, createdAt: 1 });
export const MilestoneSubmission = mongoose.model("MilestoneSubmission", milestoneSubmissionSchema);

// Awards are permanent: one per student per level, never edited or deleted.
const milestoneAwardSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    level: { type: Number, required: true },
    submissionId: { type: Schema.Types.ObjectId, ref: "MilestoneSubmission" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    snapshot: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: "awardedAt", updatedAt: false } },
);
milestoneAwardSchema.index({ userId: 1, level: 1 }, { unique: true });
milestoneAwardSchema.index({ level: 1, awardedAt: 1 });

const immutable = function () {
  throw new Error("Milestone awards are permanent");
};
for (const op of [
  "updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "findOneAndReplace",
  "deleteOne", "deleteMany", "findOneAndDelete",
]) {
  milestoneAwardSchema.pre(op, immutable);
}
milestoneAwardSchema.pre("save", function () {
  if (!this.isNew) immutable();
});
export const MilestoneAward = mongoose.model("MilestoneAward", milestoneAwardSchema);
