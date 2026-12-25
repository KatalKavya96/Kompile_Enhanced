import mongoose, { Schema } from "mongoose";

// Links shown on the Resources tab of the Practice page. Sheets and company-wise questions have
// their own collections; this holds Newton OAs and external links.
const resourceSchema = new Schema(
  {
    category: { type: String, enum: ["newton-oa", "external"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    tags: { type: [String], default: [] },
    company: { type: String, trim: true, maxlength: 60, default: "" },
    level: { type: Number, min: 1, default: null }, // related milestone, if any
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
resourceSchema.index({ category: 1, createdAt: -1 });

export const Resource = mongoose.model("Resource", resourceSchema);
