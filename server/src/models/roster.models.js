import mongoose, { Schema } from "mongoose";

// The official student list, uploaded by an admin. It isn't an account: it
// tells admins who still has to join, and which group each student is in.
const rosterEntrySchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    fullname: { type: String, trim: true, maxlength: 100, default: "" },
    group: { type: String, trim: true, maxlength: 60, default: "" },
    graduationYear: { type: Number, default: null },
  },
  { timestamps: true },
);

export const RosterEntry = mongoose.model("RosterEntry", rosterEntrySchema);
