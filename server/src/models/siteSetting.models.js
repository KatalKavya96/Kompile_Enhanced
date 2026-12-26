import mongoose, { Schema } from "mongoose";

// Switches an admin can change while the site runs. One document per switch.
const siteSettingSchema = new Schema(
  { _id: { type: String }, on: { type: Boolean, required: true } },
  { timestamps: true },
);

export const SiteSetting = mongoose.model("SiteSetting", siteSettingSchema);
