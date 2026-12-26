import { Router } from "express";
import passport, { COLLEGE_ONLY, isGoogleAuthConfigured } from "../config/passport.js";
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
import { returnFromSheetAccess } from "../controllers/scoreSheet.controller.js";
import { isEmailConfigured } from "../utils/mail.js";
import { allowedEmailDomains } from "../utils/email-domain.js";
import { validate } from "../middlewares/validator.middleware.js";
import {
  userChangeCurrentPasswordValidator,
  userForgotPasswordValidator,
  userLoginValidator,
  userRegisterValidator,
  userResetForgotPasswordValidator,
} from "../validators/index.js";
import { verifyJWT, verifySession } from "../middlewares/auth.middleware.js";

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
  res.json({
    success: true,
    data: { google: isGoogleAuthConfigured(), email: isEmailConfigured(), domains: allowedEmailDomains() },
  });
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
    // Always offer a choice of account, or someone who picked the wrong one is
    // sent straight back to the same error. "*" makes Google favour
    // organisation accounts. It's only a hint; the server checks the address.
    prompt: "select_account",
    hd: "*",
  }),
);
router.route("/google/callback").get(
  requireGoogle,
  returnFromSheetAccess,
  (req, res, next) =>
    passport.authenticate("google", { session: false }, (err, user, info) => {
      if (err) return next(err);
      if (!user) {
        const reason = info?.code === COLLEGE_ONLY ? COLLEGE_ONLY : "google_auth_failed";
        return res.redirect(`${process.env.CLIENT_URL}/login?error=${reason}`);
      }
      req.user = user;
      next();
    })(req, res, next),
  googleAuthCallback,
);
router
  .route("/forgot-password")
  .post(authLimiter, userForgotPasswordValidator(), validate, forgotPasswordRequest);
router
  .route("/reset-password/:resetToken")
  .post(authLimiter, userResetForgotPasswordValidator(), validate, resetForgotPassword);

//secure routes
router.route("/logout").post(verifySession, logoutUser);
router.route("/current-user").get(verifySession, getCurrentUser);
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
