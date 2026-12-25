import { PlatformProfile, User } from "../models/user.models.js";
import { recordAudit } from "../utils/audit.js";
import { escapeRegex } from "../utils/regex.js";
import { recomputeUserStats } from "./userStats.service.js";

// Once a student proves a LeetCode account is theirs, takes it off everyone who
// only typed its username in, along with the numbers copied from it. They are
// asked for their own username the next time they save their settings.
export async function releaseUnprovenHandle(req, handle, ownerId) {
  const entry = { platform: "leetcode", username: { $regex: `^${escapeRegex(handle)}$`, $options: "i" }, isVerified: { $ne: true } };
  const others = await User.find({ _id: { $ne: ownerId }, connectedPlatforms: { $elemMatch: entry } }).select("_id").lean();
  for (const { _id } of others) {
    const { modifiedCount } = await User.updateOne({ _id }, { $pull: { connectedPlatforms: entry } });
    if (!modifiedCount) continue; // they changed it themselves in the meantime
    await PlatformProfile.deleteOne({ userId: _id, platform: "leetcode", handle: entry.username });
    await recomputeUserStats(_id);
    await recordAudit({
      req,
      action: "handle.release",
      targetType: "user",
      targetId: _id,
      before: { platform: "leetcode", handle },
      after: { platform: "leetcode", handle: null },
    });
  }
}
