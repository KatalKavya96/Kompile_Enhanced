import mongoose from "mongoose";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { Resource } from "../models/resource.models.js";
import { recordAudit } from "../utils/audit.js";

const CATEGORIES = ["newton-oa", "external"];

// Only http(s) links, so a "javascript:" URL can never be stored and clicked.
export function safeUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value.trim());
    return ["http:", "https:"].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

function readBody(body = {}) {
  const category = body.category;
  if (!CATEGORIES.includes(category)) throw new ApiError(400, "Category must be newton-oa or external");
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > 120) throw new ApiError(400, "Title is required (up to 120 characters)");
  const url = safeUrl(body.url);
  if (!url || url.length > 500) throw new ApiError(400, "Give a full http(s) link");
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags.filter((t) => typeof t === "string").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8).map((t) => t.slice(0, 30))
    : [];
  const level = body.level === undefined || body.level === null || body.level === "" ? null : Number(body.level);
  if (level !== null && !(Number.isInteger(level) && level >= 1 && level <= 20)) throw new ApiError(400, "Invalid milestone level");
  return { category, title, url, description: str(body.description, 300), company: str(body.company, 60), tags, level };
}

export const listResources = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category !== undefined) {
    if (!CATEGORIES.includes(req.query.category)) throw new ApiError(400, "Unknown category");
    filter.category = req.query.category;
  }
  const resources = await Resource.find(filter)
    .select("category title url description tags company level createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  return res.status(200).json(new ApiResponse(200, { resources }, "Resources"));
});

export const createResource = asyncHandler(async (req, res) => {
  const data = readBody(req.body);
  const resource = await Resource.create({ ...data, createdBy: req.user._id });
  await recordAudit({ req, action: "resource.create", targetType: "resource", targetId: resource._id, after: data });
  return res.status(201).json(new ApiResponse(201, { resource }, "Resource added"));
});

export const updateResource = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, "Invalid id");
  const data = readBody(req.body);
  const before = await Resource.findById(req.params.id).lean();
  if (!before) throw new ApiError(404, "Resource not found");
  const resource = await Resource.findByIdAndUpdate(req.params.id, { $set: data }, { returnDocument: "after" });
  await recordAudit({ req, action: "resource.update", targetType: "resource", targetId: resource._id, before, after: data });
  return res.status(200).json(new ApiResponse(200, { resource }, "Resource updated"));
});

export const deleteResource = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, "Invalid id");
  const before = await Resource.findByIdAndDelete(req.params.id).lean();
  if (!before) throw new ApiError(404, "Resource not found");
  await recordAudit({ req, action: "resource.delete", targetType: "resource", targetId: before._id, before });
  return res.status(200).json(new ApiResponse(200, {}, "Resource removed"));
});
