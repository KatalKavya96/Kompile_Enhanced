import { Router } from "express";
import passport, { isGoogleAuthConfigured } from "../config/passport.js";
import { ApiError } from "../utils/api-error.js";
import {
  changeCurrentPassword,
  forgotPasswordRequest,
  getCurrentUser,
  googleAuthCallback,
  login,
  logoutUser,
  refreshAccessToken,
  registerUser,
  resendEmailVerification,
  resetForgotPassword,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { isEmailConfigured } from "../utils/mail.js";
import { validate } from "../middlewares/validator.middleware.js";
import {
  userChangeCurrentPasswordValidator,
  userForgotPasswordValidator,
  userLoginValidator,
  userRegisterValidator,
  userResetForgotPasswordValidator,
} from "../validators/index.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

import { authLimiter, changePasswordLimiter, loginLimiter } from "../middlewares/security.middleware.js";

let router = Router();

// Public routes
router.route("/register").post(authLimiter, userRegisterValidator(), validate, registerUser);
router.route("/login").post(loginLimiter, userLoginValidator(), validate, login);

router.route("/verify-email/:verificationToken").get(verifyEmail);
router.route("/refresh-token").post(refreshAccessToken);
router.route("/resend-email-verification").post(authLimiter, userForgotPasswordValidator(), validate, resendEmailVerification);

// Which sign-in methods the client should offer.
router.route("/providers").get((req, res) => {
  res.json({ success: true, data: { google: isGoogleAuthConfigured(), email: isEmailConfigured() } });
});

const requireGoogle = (req, res, next) => {
  if (!isGoogleAuthConfigured()) {
    throw new ApiError(503, "Google sign-in is not available. Use your email and password.");
  }
  next();
};

// Google OAuth — session:false because the app uses stateless JWT cookies
router.route("/google").get(
  requireGoogle,
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  }),
);
router.route("/google/callback").get(
  requireGoogle,
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${process.env.CLIENT_URL}/login?error=google_auth_failed`,
  }),
  googleAuthCallback,
);
router
  .route("/forgot-password")
  .post(authLimiter, userForgotPasswordValidator(), validate, forgotPasswordRequest);
router
  .route("/reset-password/:resetToken")
  .post(authLimiter, userResetForgotPasswordValidator(), validate, resetForgotPassword);

//secure routes
router.route("/logout").post(verifyJWT, logoutUser);
router.route("/current-user").get(verifyJWT, getCurrentUser);
router
  .route("/change-password")
  .post(
    verifyJWT,
    changePasswordLimiter,
    userChangeCurrentPasswordValidator(),
    validate,
    changeCurrentPassword,
  );


export default router;
