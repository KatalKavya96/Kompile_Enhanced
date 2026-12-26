import { RosterEntry } from "../models/roster.models.js";
import { SiteSetting } from "../models/siteSetting.models.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/api-error.js";
import { remember } from "../utils/remember.js";

// Who may use LCC DSA. While the "list only" switch is on, that is everyone on
// the uploaded student list, plus admins. Off, any college account may.
const LIST_ONLY = "listOnly";
export const NOT_ON_LIST = "NOT_ON_LIST";

// Checked on every request, so it is kept in memory. Every change made through
// the site clears it; one made in the database itself counts within a minute.
const access = remember(async () => {
  const setting = await SiteSetting.findById(LIST_ONLY).lean();
  if (!setting?.on) return { on: false, emails: null };
  const emails = new Set(await RosterEntry.distinct("email"));
  // An empty list would shut out the whole batch, so it shuts out nobody.
  return { on: true, emails: emails.size ? emails : null };
});
export const clearListAccess = () => access.clear();

export async function mayUseSite({ role, email }) {
  if (role === "admin") return true;
  const { emails } = await access();
  return !emails || emails.has(email);
}

export function notOnListError() {
  const err = new ApiError(403, "LCC DSA is open to one batch for now, and this email isn't on its student list. Ask your pod lead to add you.");
  err.code = NOT_ON_LIST;
  return err;
}

// Adds to a User query so it finds only accounts that may use the site.
export async function onlyAllowed(match = {}) {
  const { emails } = await access();
  if (!emails) return match;
  return { $and: [match, { $or: [{ role: "admin" }, { email: { $in: [...emails] } }] }] };
}

export async function setListOnly(on) {
  await SiteSetting.updateOne({ _id: LIST_ONLY }, { $set: { on } }, { upsert: true });
  clearListAccess();
}

// For admins: the switch, and the student accounts that aren't on the list,
// which are the ones it shuts out. Newest first.
export async function listAccessReport() {
  const [setting, emails] = await Promise.all([SiteSetting.findById(LIST_ONLY).lean(), RosterEntry.distinct("email")]);
  const accounts = await User.find({ role: "student", email: { $nin: emails } })
    .select("username fullname email education.graduationYear createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  return {
    on: Boolean(setting?.on),
    listed: emails.length,
    unlisted: accounts.map((u) => ({
      _id: u._id,
      name: u.fullname || u.username,
      email: u.email,
      graduationYear: u.education?.graduationYear ?? null,
      joinedAt: u.createdAt,
    })),
  };
}
