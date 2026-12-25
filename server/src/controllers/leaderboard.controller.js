import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { buildLeaderboard, buildRoomContestLeaderboard } from "../services/leaderboard.service.js";
import { RoomMember } from "../models/roomMember.models.js";
import { loadRows, rankRows } from "../services/rankings.service.js";
import { earnedLevels } from "../services/milestone.service.js";

// Room boards for LeetCode numbers use the verified accounts only,
// unlike the pod leaderboard. Codeforces stays as before (optional, not verified).
const VERIFIED_ROOM_METRICS = { totalQuestions: "questions", leetcodeRating: "rating" };

async function withMilestones(entries) {
  const levelOf = await earnedLevels(entries.map((e) => e.userId));
  return entries.map((e) => ({ ...e, milestone: levelOf(e.userId) }));
}

// Kept for older clients. LeetCode metrics count verified accounts only; the
// new endpoint is GET /leaderboard/pod.
export const getGlobalLeaderboard = asyncHandler(async (req, res) => {
  const { metric = "totalQuestions", page = 1, limit = 20 } = req.query;
  const verifiedMetric = VERIFIED_ROOM_METRICS[metric];
  let leaderboard;
  if (verifiedMetric) {
    const start = (Number(page) - 1) * Number(limit);
    leaderboard = rankRows(await loadRows({ verifiedOnly: true }), verifiedMetric, { rankedOnly: true })
      .slice(start, start + Number(limit))
      .map(({ rank, userId, username, avatar, value }) => ({ rank, userId, username, avatar, value }));
  } else {
    leaderboard = await buildLeaderboard({ metric, page: Number(page), limit: Number(limit) });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, await withMilestones(leaderboard), "Leaderboard fetched successfully"),
    );
});

export const getRoomLeaderboard = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { metric = "totalQuestions" } = req.query;

  const isMember = await RoomMember.findOne({ roomId, userId: req.user._id });
  if (!isMember) {
    throw new ApiError(403, "You are not a member of this room");
  }

  const members = await RoomMember.find({ roomId }).select("userId").lean();
  const memberIds = members.map((member) => member.userId);

  const verifiedMetric = VERIFIED_ROOM_METRICS[metric];
  const leaderboard = metric === "contestPoints"
    ? await buildRoomContestLeaderboard(roomId, memberIds)
    : verifiedMetric
      ? rankRows(await loadRows({ userIds: memberIds, verifiedOnly: true }), verifiedMetric, { rankedOnly: true }).map((r) => ({
          rank: r.rank,
          userId: r.userId,
          username: r.username,
          avatar: r.avatar,
          value: r.value,
        }))
      : await buildLeaderboard({
        metric,
        userIds: memberIds,
        page: 1,
        limit: memberIds.length || 1,
      });

  return res
    .status(200)
    .json(
      new ApiResponse(200, await withMilestones(leaderboard), "Leaderboard fetched successfully"),
    );
});
