import jwt from "jsonwebtoken";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { ApiError } from "../utils/api-error.js";
import { readToken } from "./auth.middleware.js";

// Blocks NoSQL operator injection such as {"email": {"$gt": ""}}: any key that
// contains "$" or "." anywhere in body, query or params is rejected. "Contains",
// not "starts with": Express 5's simple query parser keeps "start[$gt]=1" as one
// literal key, and a later switch to the extended parser would turn it into an
// operator.
const hasOperatorKey = (value, depth = 0) => {
  if (depth > 20) return true;
  if (Array.isArray(value)) return value.some((v) => hasOperatorKey(v, depth + 1));
  if (value && typeof value === "object") {
    return Object.entries(value).some(
      ([key, v]) => key.includes("$") || key.includes(".") || hasOperatorKey(v, depth + 1),
    );
  }
  return false;
};

export const rejectMongoOperators = (req, res, next) => {
  if (hasOperatorKey(req.body) || hasOperatorKey(req.query) || hasOperatorKey(req.params)) {
    return next(new ApiError(400, "Invalid characters in request"));
  }
  next();
};

const limiter = (options) =>
  rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res, next, opts) =>
      next(new ApiError(429, opts.message || "Too many requests, please try again later.")),
    ...options,
  });

// Everyone on the campus Wi-Fi shares a few public IP addresses, so a plain
// per-IP limit would let one student lock the whole batch out. Brute force on
// one account is stopped by a tight limit per IP + email; trying one password
// on many accounts is stopped by a wider limit per IP.
const AUTH_WINDOW = {
  windowMs: 15 * 60 * 1000,
  message: "Too many attempts. Please wait 15 minutes and try again.",
};
const perAccount = limiter({
  ...AUTH_WINDOW,
  limit: Number(process.env.AUTH_RATE_LIMIT || 20),
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return `${ipKeyGenerator(req.ip)}|${email.slice(0, 254)}`;
  },
});
const authIpLimit = Number(process.env.AUTH_IP_RATE_LIMIT || 300);
export const loginLimiter = [
  limiter({ ...AUTH_WINDOW, limit: authIpLimit, skipSuccessfulRequests: true }),
  perAccount,
];
export const authLimiter = [limiter({ ...AUTH_WINDOW, limit: authIpLimit }), perAccount];

const perUser = (req) => (req.user?._id ? String(req.user._id) : ipKeyGenerator(req.ip));

// Checking the old password is a guess at a credential too.
export const changePasswordLimiter = limiter({
  ...AUTH_WINDOW,
  limit: Number(process.env.AUTH_RATE_LIMIT || 20),
  keyGenerator: perUser,
});

// Platform syncs call LeetCode/Codeforces; limit per signed-in user.
export const syncLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.SYNC_RATE_LIMIT || 5),
  keyGenerator: perUser,
  message: "Too many sync requests. Please wait a few minutes.",
});

// Its own counter, so syncing right before a submission doesn't use it up.
export const submitLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.SUBMIT_RATE_LIMIT || 10),
  keyGenerator: perUser,
});

// For changes that leave a permanent row behind, such as an audit entry or a room.
// A script on the page could otherwise fill the small database.
export const writeLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.WRITE_RATE_LIMIT || 30),
  keyGenerator: perUser,
  message: "Too many changes. Please wait a few minutes.",
});

// Ownership checks call LeetCode; a student needs only a few tries.
export const verifyLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.VERIFY_RATE_LIMIT || 10),
  keyGenerator: perUser,
  message: "Too many verification attempts. Please wait a few minutes.",
});

// The page asks this one by itself every few seconds for up to ten minutes, and
// students asking together share one call to LeetCode.
export const submissionCheckLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.SUBMISSION_CHECK_RATE_LIMIT || 100),
  keyGenerator: perUser,
  message: "Too many checks. Please wait a few minutes.",
});

// Signed-in requests are counted per student, everything else per IP. The token
// is verified here, so a made-up one can't be used to get a fresh allowance.
export const apiKey = (req) => {
  try {
    return `user:${jwt.verify(readToken(req), process.env.ACCESS_TOKEN_SECRET)._id}`;
  } catch {
    return ipKeyGenerator(req.ip);
  }
};

// Broad ceiling for the whole API. Before a student is signed in we only know
// their IP address, which on campus is the address of everyone else too, so that
// one has room for a full lecture hall signing in within a minute.
export const apiLimiter = limiter({
  keyGenerator: (req) => (req.rateKey = apiKey(req)),
  windowMs: 60 * 1000,
  limit: (req) =>
    req.rateKey.startsWith("user:")
      ? Number(process.env.API_RATE_LIMIT || 300)
      : Number(process.env.API_IP_RATE_LIMIT || 3000),
});

// Cache-Control helper for read endpoints.
export const cacheFor = (seconds, scope = "public") => (req, res, next) => {
  res.set("Cache-Control", `${scope}, max-age=${seconds}`);
  next();
};
