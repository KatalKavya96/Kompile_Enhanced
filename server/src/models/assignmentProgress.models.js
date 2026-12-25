import mongoose, { Schema } from "mongoose";

// One document per student, whose _id is the student's own id. That keeps it
// unique without an extra index to build on deploy.
// solved: { [problem key]: { at: Date, verified: Boolean } }. verified means
// the solve was seen on the student's verified LeetCode account.
const assignmentProgressSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, ref: "User" },
    solved: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false },
);

export const AssignmentProgress = mongoose.model("AssignmentProgress", assignmentProgressSchema);
