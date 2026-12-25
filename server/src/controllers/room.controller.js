import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { Room } from "../models/room.models.js";
import { RoomMember } from "../models/roomMember.models.js";
import {
  createRoomWithAdmin,
  joinRoomByCode,
  leaveRoom,
} from "../services/room.service.js";
import { earnedLevels } from "../services/milestone.service.js";
import { lccAdmins } from "../services/lccAdmin.service.js";

export const createRoom = asyncHandler(async (req, res) => {
  const { name, maxMembers } = req.body;

  const room = await createRoomWithAdmin({
    name,
    maxMembers,
    userId: req.user._id,
  });
  return res
    .status(201)
    .json(new ApiResponse(201, { room }, "Room created successfully"));
});

export const joinRoom = asyncHandler(async (req, res) => {
  const { inviteCode } = req.body;
  const room = await joinRoomByCode({ inviteCode, userId: req.user._id });
  return res
    .status(200)
    .json(new ApiResponse(200, { room }, "Room joined successfully"));
});

export const getMyRooms = asyncHandler(async (req, res) => {
  const memberships = await RoomMember.find({ userId: req.user._id })
    .populate("roomId")
    .lean();

  const rooms = await Promise.all(
    memberships.filter((m) => m.roomId).map(async (m) => {
      const memberCount = await RoomMember.countDocuments({
        roomId: m.roomId._id,
      });
      return { ...m.roomId, role: m.role, memberCount };
    }),
  );
  return res
    .status(200)
    .json(new ApiResponse(200, { rooms }, "Rooms fetched successfully"));
});

export const leaveRoomHandler = asyncHandler(async (req, res) => {
  const { roomId } = req.params;

  await leaveRoom({ roomId, userId: req.user._id });

  return res.status(200).json(new ApiResponse(200, {}, "Left room"));
});

export const getRoomDetail = asyncHandler(async (req, res) => {
  const { roomId } = req.params;

  const membership = await RoomMember.findOne({ roomId, userId: req.user._id });
  if (!membership) throw new ApiError(403, "You are not a member of this room");

  const room = await Room.findById(roomId).lean();

  if (!room) throw new ApiError(404, "Room not found");

  const members = await RoomMember.find({ roomId })
    .populate("userId", "username avatar")
    .lean();
  const ids = members.filter((m) => m.userId).map((m) => m.userId._id);
  const [levelOf, isLccAdmin] = await Promise.all([earnedLevels(ids), lccAdmins(ids)]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        room,
        viewerRole: membership.role,
        canCreateContests: membership.role === "admin" || membership.canCreateContests,
        members: members.filter((m) => m.userId).map((m) => ({
          userId: m.userId._id,
          username: m.userId.username,
          avatar: m.userId.avatar,
          milestone: levelOf(m.userId._id),
          lccAdmin: isLccAdmin(m.userId._id),
          role: m.role,
          canCreateContests: Boolean(m.canCreateContests),
          joinedAt: m.joinedAt,
        })),
      },
      "Room detail fetched",
    ),
  );
});
