import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { recordAudit } from "../utils/audit.js";
import { remember } from "../utils/remember.js";
import { Announcement, MAX_ANNOUNCEMENT_LENGTH } from "../models/announcement.models.js";

// Students are in India, the server's clock is not. en-CA writes YYYY-MM-DD,
// so days compare as plain text.
const todayInIndia = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const isLive = ({ lastDay }) => !lastDay || lastDay >= todayInIndia();
const isDay = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

// Every student's home page asks for these, so they are read from the database
// once a minute at most. Saving a change clears it, so students see it at once.
const allAnnouncements = remember(() =>
  Announcement.find().select("text lastDay createdAt").sort({ createdAt: -1 }).lean());

function readBody(body) {
  const text = typeof body?.text === "string" ? body.text.replace(/\r\n?/g, "\n").trim() : "";
  if (!text) throw new ApiError(400, "Write the announcement first");
  if (text.length > MAX_ANNOUNCEMENT_LENGTH) {
    throw new ApiError(400, `Keep it to ${MAX_ANNOUNCEMENT_LENGTH} characters`);
  }
  const lastDay = body.lastDay || null;
  if (lastDay && !isDay(lastDay)) throw new ApiError(400, "The last day isn't a valid date");
  if (lastDay && lastDay < todayInIndia()) throw new ApiError(400, "The last day has already passed. Pick a later one or leave it empty.");
  return { text, lastDay };
}

const checkId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid announcement id");
  return id;
};
const forAudit = ({ text, lastDay }) => ({ text, lastDay });

export const listLiveAnnouncements = asyncHandler(async (req, res) => {
  const announcements = (await allAnnouncements()).filter(isLive);
  return res.status(200).json(new ApiResponse(200, { announcements }, "Announcements"));
});

// Admins also see the ones that have ended.
export const listAllAnnouncements = asyncHandler(async (req, res) => {
  const announcements = (await allAnnouncements()).map((a) => ({ ...a, live: isLive(a) }));
  return res.status(200).json(new ApiResponse(200, { announcements }, "Announcements"));
});

export const createAnnouncement = asyncHandler(async (req, res) => {
  const data = readBody(req.body);
  const announcement = await Announcement.create({ ...data, createdBy: req.user._id });
  allAnnouncements.clear();
  await recordAudit({ req, action: "announcement.create", targetType: "announcement", targetId: announcement._id, after: data });
  return res.status(201).json(new ApiResponse(201, {}, "Announcement posted"));
});

export const updateAnnouncement = asyncHandler(async (req, res) => {
  const id = checkId(req.params.id);
  const data = readBody(req.body);
  const before = await Announcement.findByIdAndUpdate(id, { $set: data }).lean();
  if (!before) throw new ApiError(404, "Announcement not found");
  allAnnouncements.clear();
  await recordAudit({ req, action: "announcement.update", targetType: "announcement", targetId: before._id, before: forAudit(before), after: data });
  return res.status(200).json(new ApiResponse(200, {}, "Announcement updated"));
});

export const deleteAnnouncement = asyncHandler(async (req, res) => {
  const before = await Announcement.findByIdAndDelete(checkId(req.params.id)).lean();
  if (!before) throw new ApiError(404, "Announcement not found");
  allAnnouncements.clear();
  await recordAudit({ req, action: "announcement.delete", targetType: "announcement", targetId: before._id, before: forAudit(before) });
  return res.status(200).json(new ApiResponse(200, {}, "Announcement removed"));
});
