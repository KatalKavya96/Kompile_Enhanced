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
  const metric = req.query.metric ?? "milestone";
  if (!RANKING_METRICS[metric]) {
    throw new ApiError(400, `metric must be one of: ${Object.keys(RANKING_METRICS).join(", ")}`);
  }
  const year = intOrNull(req.query.year);
  const level = intOrNull(req.query.level);
  const minQuestions = intOrNull(req.query.minQuestions);
  const minPeak = intOrNull(req.query.minPeak);
  const page = intOrNull(req.query.page) ?? 1;
  const limit = intOrNull(req.query.limit) ?? 25;
  if ([year, level, minQuestions, minPeak].some(Number.isNaN)) {
    throw new ApiError(400, "year, level, minQuestions and minPeak must be whole numbers");
  }
  const { verified } = req.query;
  if (![undefined, "", "true", "false"].includes(verified)) throw new ApiError(400, "verified must be true or false");
  if (!(page >= 1 && page <= 10_000)) throw new ApiError(400, "page must be 1 or more");
  if (!(limit >= 1 && limit <= 100)) throw new ApiError(400, "limit must be between 1 and 100");
  if (level != null && (level < 0 || level > 20)) throw new ApiError(400, "Unknown milestone level");

  const data = await getRankings({
    metric,
    year,
    level,
    verified: verified ? verified === "true" : null,
    minQuestions,
    minPeak,
    page,
    limit,
    userId: req.user._id,
  });
  return res.status(200).json(new ApiResponse(200, data, "Leaderboard"));
});
