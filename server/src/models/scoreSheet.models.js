import mongoose, { Schema } from "mongoose";

// The Google Sheet that marks are synced from: one row, remembered so the link
// is pasted once. Nobody's Google access is ever stored.
const scoreSheetSchema = new Schema(
  {
    _id: { type: String, default: "scores" },
    link: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);
export const ScoreSheet = mongoose.model("ScoreSheet", scoreSheetSchema);
