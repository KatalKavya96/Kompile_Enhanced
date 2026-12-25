import { ApiError } from "../utils/api-error.js";
import { recordAudit } from "../utils/audit.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ContestEvent } from "../models/contestEvent.models.js";
import { fetchAndStoreContests } from "../services/contestEvent.service.js";
import { remember } from "../utils/remember.js";

const MAX_RANGE_DAYS = 100;
// Short names the client can send instead of a contest's host.
export const CALENDAR_PLATFORMS = {
  leetcode: "leetcode.com",
  codeforces: "codeforces.com",
  codechef: "codechef.com",
  atcoder: "atcoder.jp",
  hackerrank: "hackerrank.com",
  gfg: "geeksforgeeks.org",
};

const parseDate = (value, fallback) => {
  if (value === undefined) return fallback;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new ApiError(400, "start and end must be valid dates");
  return d;
};

export const getContestEvents = asyncHandler(async (req, res) => {
  const now = new Date();
  const start = parseDate(req.query.start, new Date(now.getFullYear(), now.getMonth(), 1));
  const end = parseDate(req.query.end, new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59));
  if (end < start) throw new ApiError(400, "end must be after start");
  if (end - start > MAX_RANGE_DAYS * 86_400_000) {
    throw new ApiError(400, `Ask for at most ${MAX_RANGE_DAYS} days at a time`);
  }

  const filter = { start: { $gte: start, $lte: end } };
  if (req.query.platforms !== undefined) {
    const names = String(req.query.platforms).split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
    const hosts = names.map((n) => CALENDAR_PLATFORMS[n]);
    if (!names.length || hosts.some((h) => !h)) {
      throw new ApiError(400, `platforms must be from: ${Object.keys(CALENDAR_PLATFORMS).join(", ")}`);
    }
    filter.resource = { $in: hosts };
  }

  const events = await ContestEvent.find(filter)
    .select("event resource host href start end duration")
    .sort({ start: 1 })
    .limit(1000)
    .lean();

  return res
    .status(200)
    .json(new ApiResponse(200, events, "Contest events fetched"));
});

// Every page asks for this, so it is read once a minute for everyone.
const todayContests = remember(() => {
  // The server's own clock is usually on UTC, so name India's day explicitly.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const startOfDay = new Date(`${today}T00:00:00+05:30`);
  const endOfDay = new Date(startOfDay.getTime() + 86_400_000);

  return ContestEvent.find({
    start: { $gte: startOfDay, $lt: endOfDay },
  })
    .sort({ start: 1 })
    .lean()
    .exec();
});

export const getTodayContests = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, await todayContests(), "Today's contests fetched"));
});

export const syncContestEvents = asyncHandler(async (req, res) => {
  const count = await fetchAndStoreContests();
  await recordAudit({ req, action: "contests.sync", targetType: "contestEvents", after: { upserted: count } });
  return res
    .status(200)
    .json(new ApiResponse(200, { upserted: count }, "Contest sync complete"));
});
