import { PRIVATE_FIELDS, User } from "../models/user.models.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import jwt from "jsonwebtoken";

const readToken = (req) =>
  req.cookies?.accessToken || req.header("Authorization")?.replace(/^Bearer\s+/i, "").trim();

// The account behind an access token, or null. A token made before the last
// password change carries an old session version and is refused.
async function userFromToken(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    return null;
  }
  const user = await User.findById(decoded._id).select(PRIVATE_FIELDS);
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
