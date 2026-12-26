import crypto from "crypto";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { User } from "../models/user.models.js";
import { isAllowedEmail } from "../utils/email-domain.js";

// Google sign-in is optional: without both keys the strategy is not
// registered and the Google routes answer 503 instead of crashing the server.
export const isGoogleAuthConfigured = (env = process.env) =>
  Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());

// The login page shows the college-only error for this code.
export const COLLEGE_ONLY = "college_only";

const STATE_COOKIE = "oauthState";
export const stateCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
});

// Ties the Google callback to the browser that started the sign-in. Without it
// an attacker could send a victim a finished callback link and sign them in to
// the attacker's account. Passport's own store needs server sessions, which
// this app doesn't use, so the value lives in a short cookie.
export const cookieStateStore = {
  store(req, callback) {
    const state = crypto.randomBytes(24).toString("hex");
    req.res.cookie(STATE_COOKIE, state, { ...stateCookieOptions(), maxAge: 10 * 60 * 1000 });
    callback(null, state);
  },
  verify(req, state, callback) {
    const expected = req.cookies?.[STATE_COOKIE];
    req.res.clearCookie(STATE_COOKIE, stateCookieOptions());
    const ok = typeof state === "string" && Boolean(expected) && state === expected;
    callback(null, ok, ok ? undefined : { message: "Sign-in expired. Please try again." });
  },
};

// Finds or creates the student behind a Google profile. Returns null when the
// address isn't a verified university one.
export async function findOrCreateGoogleUser(profile) {
  const { value, verified } = profile.emails?.[0] ?? {};
  if (!value) throw new Error("No email returned from Google");
  const email = value.trim().toLowerCase();
  if (verified !== true || !isAllowedEmail(email)) return null;

  const linked = await User.findOne({ googleId: profile.id }).select("-stats");
  if (linked) return linked;

  const existing = await User.findOne({ email });
  if (existing) {
    if (!existing.isEmailVerified) {
      // Nobody has proved they own this address until now, so whoever signed
      // up with it may be someone else. Drop their password and sessions, or
      // they would share the account with its real owner.
      existing.password = undefined;
      existing.emailVerificationToken = undefined;
      existing.emailVerificationExpiry = undefined;
      existing.revokeSessions();
    }
    existing.googleId = profile.id;
    existing.isEmailVerified = true; // Google has checked the address
    existing.authProvider = "google";
    await existing.save({ validateBeforeSave: false });
    return existing;
  }

  const base = email.split("@")[0].replace(/[^a-z0-9_]/g, "_").slice(0, 20);
  const candidate = `${base}_${profile.id.slice(-4)}`;
  const taken = await User.exists({ username: candidate });
  return User.create({
    email,
    username: taken ? `${base}_${profile.id.slice(-6)}` : candidate,
    fullname: profile.displayName || base,
    avatar: { url: profile.photos?.[0]?.value || "", localPath: "" },
    googleId: profile.id,
    authProvider: "google",
    isEmailVerified: true,
  });
}

if (isGoogleAuthConfigured()) passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,
      store: cookieStateStore,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const user = await findOrCreateGoogleUser(profile);
        done(null, user || false, user ? undefined : { code: COLLEGE_ONLY });
      } catch (err) {
        done(err, null);
      }
    },
  ),
);

export default passport;
