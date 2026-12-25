import mongoose, { Schema } from "mongoose";

// The official student list, uploaded by an admin. It isn't an account: it
// tells admins who still has to join, and which group each student is in.
const rosterEntrySchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Set once and never changed by an upload. No default: the index below
    // covers only students who have one.
    enrollmentNo: { type: String, trim: true, uppercase: true },
    fullname: { type: String, trim: true, maxlength: 100, default: "" },
    group: { type: String, trim: true, maxlength: 60, default: "" },
    graduationYear: { type: Number, default: null },
  },
  { timestamps: true },
);

rosterEntrySchema.index(
  { enrollmentNo: 1 },
  { unique: true, partialFilterExpression: { enrollmentNo: { $type: "string" } } },
);

export const RosterEntry = mongoose.model("RosterEntry", rosterEntrySchema);
