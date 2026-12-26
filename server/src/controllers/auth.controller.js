import { asyncHandler } from "../utils/async-handler.js";
import { earnedLevels } from "../services/milestone.service.js";
import { mayUseSite } from "../services/listAccess.service.js";
import { applyHeldScores } from "../services/heldScore.service.js";
import { collegeOnlyMessage, isAllowedEmail } from "../utils/email-domain.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { PRIVATE_FIELDS, User, hashToken } from "../models/user.models.js";
import {
  isEmailConfigured,
  passwordResetEmail,
  sendEmail,
  verificationEmail,
} from "../utils/mail.js";
import jwt from "jsonwebtoken";
import { servesClient } from "../config/site.js";

// When this server also serves the site, the cookies are first-party and stay
// "lax". On two different domains they must be allowed cross-site; CORS and the
// JSON-only API then stop other sites from using them.
const cookieOptions = () => {
  const production = process.env.NODE_ENV === "production";
  return { httpOnly: true, secure: production, sameSite: production && !servesClient() ? "none" : "lax" };
};

// Each cookie lives as long as its token. Without a date the browser drops it
// when it closes, and phones close browsers all the time.
const setSessionCookies = (res, tokens) => {
  for (const [name, token] of Object.entries(tokens)) {
    res.cookie(name, token, { ...cookieOptions(), expires: new Date(jwt.decode(token).exp * 1000) });
  }
  return res;
};

// The site shows the signed-in student's own name with their milestone. Someone
// who isn't on the student list sees a page that says so instead.
async function withMilestone(user) {
  const [levelOf, listed] = await Promise.all([earnedLevels([user._id]), mayUseSite(user)]);
  return { ...user.toJSON(), milestone: levelOf(user._id), notOnList: !listed };
}

// Signing in must still work if this fails; opening Milestones tries again.
const giveHeldScores = (req, user) =>
  applyHeldScores(user).catch((err) => console.error(`[${req.id}] Held scores failed:`, err?.message || err));

const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");

async function sendVerificationEmail(user) {
  const { unHashedToken, hashedToken, tokenExpiry } = await user.generateTemporaryToken();
  user.emailVerificationToken = hashedToken;
  user.emailVerificationExpiry = tokenExpiry;
  await user.save({ validateBeforeSave: false });
  await sendEmail({
    email: user.email,
    subject: "Verify Email",
    content: verificationEmail(
      user.username,
      `${clientUrl()}/verify-email/${unHashedToken}`,
    ),
  });
}

const registerUser = asyncHandler(async (req, res) => {
  const {
    email,
    username,
    password,
    confirmPassword,
  } = req.body;

  if (!isEmailConfigured()) {
    throw new ApiError(503, "Email sign-up isn't available. Continue with Google instead.");
  }
  if (!isAllowedEmail(email)) {
    throw new ApiError(403, collegeOnlyMessage());
  }

  if (password !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  const existedUser = await User.findOne({ $or: [{ username }, { email }] });

  if (existedUser) {
    throw new ApiError(409, "User with email or username already exists", []);
  }

  // Platform handles are collected in onboarding, where they are validated
  // and checked for uniqueness.
  const user = await User.create({
    email,
    password,
    username,
    isEmailVerified: false,
  });

  // The account exists now, so a mail failure must not look like a failed
  // sign-up: the student can ask for the email again on the next page.
  let message = "Registration successful! Please check your email to verify your account.";
  try {
    await sendVerificationEmail(user);
  } catch (err) {
    console.error(`[${req.id}] Verification email failed:`, err?.message || err);
    message = "Account created, but we couldn't send the verification email. Use Resend in a minute.";
  }

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { email: user.email, username: user.username },
        message,
      ),
    );
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email) {
    throw new ApiError(400, "email is required");
  }
  // Same message for unknown email and wrong password, so the endpoint can't
  // be used to discover which students have accounts.
  const user = await User.findOne({ email });
  const isPasswordcorrect = user?.password
    ? await user.isPasswordCorrect(password)
    : false;
  if (!user || !isPasswordcorrect) {
    // Depends only on the domain typed, so it says nothing about who has an account.
    if (!isAllowedEmail(email)) throw new ApiError(403, collegeOnlyMessage());
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.isEmailVerified) {
    throw new ApiError(
      403,
      "Please verify your email before logging in. Check your inbox for a verification link.",
    );
  }

  await giveHeldScores(req, user);
  const tokens = await user.startSession();
  const loggedInUser = await User.findById(user._id).select(PRIVATE_FIELDS);

  return setSessionCookies(res.status(200), tokens)
    .json(
      new ApiResponse(
        200,
        // Tokens travel only in httpOnly cookies, never in the body, so a
        // script on the page can't read them.
        { user: await withMilestone(loggedInUser) },
        "User logged in successfully",
      ),
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  // Ends this device's session only.
  const { refreshToken } = req.cookies;
  if (refreshToken) {
    await User.updateOne({ _id: req.user._id }, { $pull: { sessions: { tokenHash: hashToken(refreshToken) } } });
  }

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions())
    .clearCookie("refreshToken", cookieOptions())
    .json(new ApiResponse(200, {}, "user logged out"));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, await withMilestone(req.user), "Current user fetched successfully"));
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { verificationToken } = req.params;
  if (!verificationToken) {
    throw new ApiError(404, "Email verification token is missing");
  }

  const hashedToken = hashToken(verificationToken);

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpiry: { $gt: Date.now() },
  });

  if (!user) {
    throw new ApiError(400, "Token is invalid or expired");
  }

  user.emailVerificationToken = undefined;
  user.emailVerificationExpiry = undefined;
  user.isEmailVerified = true;

  await user.save({ validateBeforeSave: false });

  return res
    .status(200)
    .json(new ApiResponse(200, { isEmailVerified: true }, "Email is Verified"));
});

// Both email endpoints give one answer whatever the address, so they can't be
// used to find out who has an account.
const resendEmailVerification = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user && !user.isEmailVerified) {
    await sendVerificationEmail(user).catch((err) =>
      console.error(`[${req.id}] Verification email failed:`, err?.message || err),
    );
  }
  return res
    .status(200)
    .json(new ApiResponse(200, {}, "If that account still needs verifying, a new link is on its way."));
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incoming = req.cookies.refreshToken;
  if (!incoming) throw new ApiError(401, "Unauthorized access");

  let decoded;
  try {
    decoded = jwt.verify(incoming, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw new ApiError(401, "Invalid refresh token");
  }
  const user = await User.findById(decoded._id).select("email username sessionVersion");
  const current = user && (decoded.sv ?? 0) === (user.sessionVersion || 0);
  const tokens = current ? await user.rotateSession(incoming) : null;
  if (!tokens) throw new ApiError(401, "Invalid refresh token");

  return setSessionCookies(res.status(200), tokens).json(
    new ApiResponse(200, {}, "Access token refreshed"),
  );
});

const forgotPasswordRequest = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const { hashedToken, unHashedToken, tokenExpiry } = await user.generateTemporaryToken();
    user.forgotPasswordToken = hashedToken;
    user.forgotPasswordExpiry = tokenExpiry;
    await user.save({ validateBeforeSave: false });

    const redirectBase =
      process.env.FORGOT_PASSWORD_REDIRECT_URL || `${clientUrl()}/forgot-password`;
    await sendEmail({
      email: user.email,
      subject: "Password reset request",
      content: passwordResetEmail(
        user.username,
        `${redirectBase.replace(/\/$/, "")}/${unHashedToken}`,
      ),
    }).catch((err) => console.error(`[${req.id}] Password reset email failed:`, err?.message || err));
  }
  return res
    .status(200)
    .json(new ApiResponse(200, {}, "If that email has an account, a reset link is on its way."));
});

const resetForgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    forgotPasswordToken: hashToken(req.params.resetToken),
    forgotPasswordExpiry: { $gt: Date.now() },
  });
  if (!user) {
    throw new ApiError(400, "Token is invalid or expired");
  }
  user.password = req.body.newPassword;
  user.forgotPasswordToken = undefined;
  user.forgotPasswordExpiry = undefined;
  // The link arrived in their inbox, which is the same proof the
  // verification email asks for.
  user.isEmailVerified = true;
  user.revokeSessions();
  await user.save({ validateBeforeSave: false });
  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password reset successfully"));
});

const changeCurrentPassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id);

  if (!user.password) {
    throw new ApiError(400, "This account signs in with Google. Use Forgot password to add a password.");
  }
  const isPasswordValid = await user.isPasswordCorrect(oldPassword);

  if (!isPasswordValid) {
    throw new ApiError(400, "Invalid old Password");
  }

  user.password = newPassword;
  user.revokeSessions();
  await user.save({ validateBeforeSave: false });
  const tokens = await user.startSession(); // keep this device signed in

  return setSessionCookies(res.status(200), tokens)
    .json(new ApiResponse(200, {}, "Password changed successfully"));
});

export const googleAuthCallback = asyncHandler(async (req, res) => {
  const user = req.user; 
  if (!user) throw new ApiError(401, "Google authentication failed");
  await giveHeldScores(req, user);

  return setSessionCookies(res, await user.startSession()).redirect(`${clientUrl()}/oauth-success`);
});

export {
  registerUser,
  login,
  logoutUser,
  getCurrentUser,
  verifyEmail,
  resendEmailVerification,
  refreshAccessToken,
  resetForgotPassword,
  forgotPasswordRequest,
  changeCurrentPassword,
};
