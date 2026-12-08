import mongoose, { Schema } from "mongoose";

// One row per verified platform account. The unique index on
// (platform, handleKey) is what guarantees that a LeetCode account can be
// verified by one student only, even when two students race each other:
// MongoDB rejects the second insert, which a find-then-save check cannot.
const handleClaimSchema = new Schema(
  {
    platform: { type: String, enum: ["leetcode", "codeforces"], required: true },
    handleKey: { type: String, required: true }, // lowercase
    handle: { type: String, required: true }, // as LeetCode spells it
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    verifiedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

handleClaimSchema.index({ platform: 1, handleKey: 1 }, { unique: true });
handleClaimSchema.index({ userId: 1, platform: 1 }, { unique: true });

export const HandleClaim = mongoose.model("HandleClaim", handleClaimSchema);
