import { User } from "../models/user.models.js";

// Who runs LCC DSA, for the "LCC Admin" tag beside a name: (id) => boolean. It
// is read from the account's role, so nobody can give themselves the tag.
export async function lccAdmins(userIds) {
  const ids = new Set((await User.distinct("_id", { _id: { $in: userIds }, role: "admin" })).map(String));
  return (id) => ids.has(String(id));
}
