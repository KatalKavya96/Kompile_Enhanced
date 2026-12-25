import { Schema, model } from "mongoose";

export const MAX_ANNOUNCEMENT_LENGTH = 500;

// A notice admins post on every student's home page. Always plain text.
const announcementSchema = new Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: MAX_ANNOUNCEMENT_LENGTH },
    // The last day it shows, as YYYY-MM-DD in India's time. null: until removed.
    lastDay: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const Announcement = model("Announcement", announcementSchema);
