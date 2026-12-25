import { User } from "../models/user.models.js";
import { ApiError } from "./api-error.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { escapeRegex } from "./regex.js";

// LeetCode usernames: letters, digits, "_" and "-". Codeforces also allows ".".
const HANDLE_RULES = {
  leetcode: /^[A-Za-z0-9_-]{1,30}$/,
  codeforces: /^[A-Za-z0-9_.-]{3,24}$/,
};

export const SUPPORTED_PLATFORMS = Object.keys(HANDLE_RULES);

// Returns the trimmed handle, "" for an empty value, or throws 400.
export function normalizeHandle(platform, value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new ApiError(400, `${platform} username must be a string`);
  const handle = value.trim();
  if (handle === "") return "";
  if (!HANDLE_RULES[platform]?.test(handle)) {
    throw new ApiError(400, `That doesn't look like a valid ${platform} username`);
  }
  return handle;
}

// An account can belong to one student only (case-insensitive). Verified LeetCode
// accounts are also held in HandleClaim, whose unique index settles races. A
// LeetCode username that was only typed in blocks nobody: otherwise a student
// could type a classmate's and keep the real owner out. The owner takes it by
// verifying (see releaseUnprovenHandle). Codeforces can't be verified, so there
// the first student to add a username keeps it.
export async function assertHandleAvailable(platform, handle, userId) {
  if (!handle) return;
  const proven = platform === "leetcode" ? { isVerified: true } : {};
  const taken = await User.exists({
    _id: { $ne: userId },
    connectedPlatforms: {
      $elemMatch: { platform, username: { $regex: `^${escapeRegex(handle)}$`, $options: "i" }, ...proven },
    },
  });
  const claimed = await HandleClaim.exists({
    platform,
    handleKey: handle.toLowerCase(),
    userId: { $ne: userId },
  });
  if (taken || claimed) {
    throw new ApiError(409, `This ${platform} account is already linked to another student`);
  }
}

// Both sites ignore case in usernames, and verification stores the site's own
// spelling, so handles are always compared without case.
export const sameHandle = (a, b) =>
  String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

// Mongoose only writes fields whose value changed since the document was
// loaded. If the entry was already unverified, setting false again would write
// nothing, and a verification finishing in between would stay on the new,
// unproven handle. Marking the fields forces the write.
export function clearVerification(entry) {
  entry.isVerified = false;
  entry.verifiedAt = null;
  entry.markModified?.("isVerified");
  entry.markModified?.("verifiedAt");
}

// Sets a platform handle on a user document (not saved). Returns
// { before, after } when it changed, or null when nothing changed.
export function applyHandle(user, platform, handle) {
  const existing = user.connectedPlatforms.find((p) => p.platform === platform);
  const before = existing?.username || "";
  if (sameHandle(before, handle)) return null;
  if (existing && handle) {
    existing.username = handle;
    existing.notFoundAt = null;
    clearVerification(existing);
  } else if (existing && !handle) {
    user.connectedPlatforms = user.connectedPlatforms.filter((p) => p.platform !== platform);
  } else if (handle) {
    user.connectedPlatforms.push({ platform, username: handle });
  }
  return { before, after: handle };
}

export function graduationYearRange(now = new Date()) {
  const year = now.getFullYear();
  return { min: year - 1, max: year + 6 };
}
