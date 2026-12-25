import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { asyncHandler } from "../utils/async-handler.js";
import { findProblem } from "../config/assignments.js";
import { fetchRecentLeetcodeAccepted } from "../services/leetcode.service.js";
import {
  assignmentReport,
  recordLeetcodeSolves,
  setSelfReported,
  studentAssignments,
} from "../services/assignment.service.js";
import { setRevision, studentToday } from "../services/today.service.js";

const leetcodeAccount = (user) => user.connectedPlatforms?.find((p) => p.platform === "leetcode");

export const listAssignments = asyncHandler(async (req, res) => {
  const data = await studentAssignments(req.user._id);
  const leetcodeVerified = Boolean(leetcodeAccount(req.user)?.isVerified);
  return res.status(200).json(new ApiResponse(200, { ...data, leetcodeVerified }, "Assignments"));
});

// Body: { completed: boolean }
export const setProblemProgress = asyncHandler(async (req, res) => {
  const problem = findProblem(req.params.key);
  if (!problem) throw new ApiError(404, "That problem isn't in any assignment");
  const completed = req.body?.completed;
  if (typeof completed !== "boolean") throw new ApiError(400, "completed must be true or false");
  const state = await setSelfReported(req.user._id, problem.key, completed);
  return res.status(200).json(new ApiResponse(200, state, "Progress saved"));
});

export const getToday = asyncHandler(async (req, res) => {
  const data = await studentToday(req.user._id);
  const leetcodeVerified = Boolean(leetcodeAccount(req.user)?.isVerified);
  return res.status(200).json(new ApiResponse(200, { ...data, leetcodeVerified }, "Problems for today"));
});

// Body: { done: boolean }
export const setProblemRevision = asyncHandler(async (req, res) => {
  const problem = findProblem(req.params.key);
  if (!problem) throw new ApiError(404, "That problem isn't in any assignment");
  const done = req.body?.done;
  if (typeof done !== "boolean") throw new ApiError(400, "done must be true or false");
  return res.status(200).json(new ApiResponse(200, await setRevision(req.user._id, problem.key, done), "Revision saved"));
});

// LeetCode shows an account's 20 most recent accepted submissions, no more.
export const checkLeetcode = asyncHandler(async (req, res) => {
  const account = leetcodeAccount(req.user);
  if (!account?.isVerified) throw new ApiError(403, "Verify your LeetCode account in your profile first.");
  const submissions = await fetchRecentLeetcodeAccepted(account.username, 20);
  const confirmed = await recordLeetcodeSolves(
    req.user._id,
    account.username,
    submissions.map((s) => ({ titleSlug: s.titleSlug, solvedAt: new Date(Number(s.timestamp) * 1000) })),
  );
  return res.status(200).json(new ApiResponse(200, { confirmed }, "LeetCode checked"));
});

export const getAssignmentReport = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, await assignmentReport(), "Assignment progress"));
});
