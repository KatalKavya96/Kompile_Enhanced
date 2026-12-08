import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { RANKING_METRICS, getRankings } from "../services/rankings.service.js";

const intOrNull = (v) => {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
};

export const getPodRankings = asyncHandler(async (req, res) => {
  const metric = req.query.metric ?? "questions";
  if (!RANKING_METRICS[metric]) {
    throw new ApiError(400, `metric must be one of: ${Object.keys(RANKING_METRICS).join(", ")}`);
  }
  const year = intOrNull(req.query.year);
  const level = intOrNull(req.query.level);
  const page = intOrNull(req.query.page) ?? 1;
  const limit = intOrNull(req.query.limit) ?? 25;
  if ([year, level].some(Number.isNaN)) throw new ApiError(400, "year and level must be whole numbers");
  if (!(page >= 1 && page <= 10_000)) throw new ApiError(400, "page must be 1 or more");
  if (!(limit >= 1 && limit <= 100)) throw new ApiError(400, "limit must be between 1 and 100");
  if (level != null && (level < 0 || level > 20)) throw new ApiError(400, "Unknown milestone level");

  const data = await getRankings({ metric, year, level, page, limit, userId: req.user._id });
  return res.status(200).json(new ApiResponse(200, data, "Leaderboard"));
});
