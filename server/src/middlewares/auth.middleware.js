import { PRIVATE_FIELDS, User } from "../models/user.models.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import jwt from "jsonwebtoken";

export const readToken = (req) =>
  req.cookies?.accessToken || req.header("Authorization")?.replace(/^Bearer\s+/i, "").trim();

// One page sends several requests at once. Those that arrive while the account is
// being read share that read; nothing is kept afterwards, so a role or password
// change counts from the next request. Handlers must not change req.user.
const loading = new Map();
function loadAccount(id) {
  let account = loading.get(id);
  if (!account) {
    account = User.findById(id).select(PRIVATE_FIELDS).exec().finally(() => loading.delete(id));
    loading.set(id, account);
  }
  return account;
}

// The account behind an access token, or null. A token made before the last
// password change carries an old session version and is refused.
async function userFromToken(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    return null;
  }
  const user = await loadAccount(String(decoded._id));
  return user && (decoded.sv ?? 0) === (user.sessionVersion || 0) ? user : null;
}

export const verifyJWT = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (!token) throw new ApiError(401, "Unauthorized request");
  const user = await userFromToken(token);
  if (!user) throw new ApiError(401, "Invalid access token");
  req.user = user;
  next();
});

// Loads req.user when a valid access token is present, and carries on as a
// visitor otherwise. For public pages that show more to the owner or an admin.
export const optionalJWT = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (token) req.user = (await userFromToken(token)) || undefined;
  next();
});
