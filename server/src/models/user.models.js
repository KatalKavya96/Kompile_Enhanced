import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

// Every query that returns a full user record leaves these out. All but `stats`
// are secret. `stats` is a year of daily activity, most of the record's size, and
// this record is read on every request; it has its own route, /platforms/stats.
export const PRIVATE_FIELDS =
  "-stats -password -refreshToken -emailVerificationToken -emailVerificationExpiry -forgotPasswordToken -forgotPasswordExpiry";

const MAX_SESSIONS = 5;
export const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

const userSchema = new Schema(
  {
    avatar: {
      type: {
        url: String,
        localPath: String,
      },
      default: {
        url: "",
        localPath: "",
      },
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    fullname: {
      type: String,
    },
    password: {
      type: String,
      required: function () {
        return this.authProvider === "local";
      },
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    googleId: {
      type: String,
      default: null,
      index: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    // Set once the student has given their graduation year and LeetCode
    // username. Until then every app route answers 403 ONBOARDING_REQUIRED.
    onboardingCompletedAt: {
      type: Date,
      default: null,
    },
    // One entry per signed-in device, newest last. Only a hash is kept, so a
    // leaked database can't be used to sign in.
    sessions: {
      type: [{ _id: false, tokenHash: String }],
      default: undefined,
      select: false,
    },
    // Goes up when the password changes. Tokens carry the version they were
    // made with, so every older one stops working at once.
    sessionVersion: { type: Number, default: 0 },
    forgotPasswordToken: {
      type: String,
    },
    forgotPasswordExpiry: {
      type: Date,
    },
    emailVerificationToken: {
      type: String,
    },
    emailVerificationExpiry: {
      type: Date,
    },
    //data
    bio: {
      type: String,
      maxLength: [200, "Bio cannot exceed 200 characters"],
      trim: true,
    },
    // Everyone is at NST, so the batch (saved as its graduation year) is all we ask.
    education: {
      graduationYear: { type: Number },
    },
    // platform data
    connectedPlatforms: [
      {
        platform: {
          type: String,
          enum: ["leetcode", "codeforces"],
          required: true,
        },
        username: { type: String, trim: true, required: true },
        isVerified: { type: Boolean, default: false },
        verifiedAt: { type: Date, default: null },
        connectedAt: { type: Date, default: Date.now },
        // Since when the site says this username doesn't exist. An outage or
        // a refused request never sets it.
        notFoundAt: { type: Date, default: null },
      },
    ],
    profileAutoSyncAttemptedAt: { type: Date, select: false },
    // Pending proof that the student owns their LeetCode account. The code
    // is shown only to its owner and expires after 30 minutes.
    leetcodeVerification: {
      type: { code: String, handle: String, expiresAt: Date },
      default: undefined,
      select: false,
    },
    // The other way to prove it: a submission on a problem the server picked,
    // made between these two times.
    leetcodeSubmissionCheck: {
      type: { problem: String, handle: String, startedAt: Date, expiresAt: Date },
      default: undefined,
      select: false,
    },
    stats: {
      totalQuestions: { type: Number, default: 0 },
      totalActiveDays: { type: Number, default: 0 },

      difficulty: {
        easy: { type: Number, default: 0 },
        medium: { type: Number, default: 0 },
        hard: { type: Number, default: 0 },
      },
      contests: {
        totalAttended: { type: Number, default: 0 },
        byPlatform: [
          {
            platform: { type: String, enum: ["leetcode", "codeforces"] },
            attended: { type: Number, default: 0 },
            rating: { type: Number, default: null },
          },
        ],
      },
      topicAnalysis: [
        {
          _id: false,
          topic: { type: String },
          count: { type: Number, default: 0 },
        },
      ],
      heatmap: [
        {
          _id: false,
          date: { type: Date },
          count: { type: Number, default: 0 },
        },
      ],
      lastSyncedAt: { type: Date },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

userSchema.virtual("onboardingComplete").get(function () {
  return Boolean(this.onboardingCompletedAt);
});

userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password) {
  return bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = async function () {
  return jwt.sign(
    {
      _id: this._id,
      email: this.email,
      username: this.username,
      sv: this.sessionVersion || 0,
    },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_EXPIRY },
  );
};

userSchema.methods.generateRefreshToken = async function () {
  return jwt.sign(
    {
      _id: this._id,
      sv: this.sessionVersion || 0,
      jti: crypto.randomUUID(),
    },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRY },
  );
};

// Starts a session on a new device; the oldest device drops off past the cap.
userSchema.methods.startSession = async function () {
  const [accessToken, refreshToken] = await Promise.all([
    this.generateAccessToken(),
    this.generateRefreshToken(),
  ]);
  await this.constructor.updateOne(
    { _id: this._id },
    {
      $push: { sessions: { $each: [{ tokenHash: hashToken(refreshToken) }], $slice: -MAX_SESSIONS } },
      $unset: { refreshToken: "" },
    },
    { strict: false },
  );
  return { accessToken, refreshToken };
};

// Swaps a session's refresh token for a new one in a single database step, so
// each refresh token works once. Returns null when it isn't an open session.
userSchema.methods.rotateSession = async function (oldRefreshToken) {
  const [accessToken, refreshToken] = await Promise.all([
    this.generateAccessToken(),
    this.generateRefreshToken(),
  ]);
  const { matchedCount } = await this.constructor.updateOne(
    { _id: this._id, "sessions.tokenHash": hashToken(oldRefreshToken) },
    { $set: { "sessions.$.tokenHash": hashToken(refreshToken) } },
  );
  return matchedCount ? { accessToken, refreshToken } : null;
};

// Signs the account out everywhere. Call before saving a new password.
userSchema.methods.revokeSessions = function () {
  this.sessionVersion = (this.sessionVersion || 0) + 1;
  this.sessions = [];
};

userSchema.methods.generateTemporaryToken = async function () {
  const unHashedToken = crypto.randomBytes(20).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(unHashedToken)
    .digest("hex");

  const tokenExpiry = Date.now() + 20 * 60 * 1000;
  return { unHashedToken, hashedToken, tokenExpiry };
};

const platformProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    handle: { type: String, required: true, trim: true },
    platform: {
      type: String,
      enum: ["leetcode", "codeforces"],
      required: true,
    },
    profileUrl: {
      type: String,
      trim: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    stats: {
      // leetcode / codeforces
      totalQuestions: { type: Number, default: 0 },
      contestRating: { type: Number, default: 0 },
      contestsAttended: { type: Number, default: 0 },
      globalRanking: { type: Number, default: null },
      topPercentage: { type: Number, default: null },
      ranking: { type: Number, default: null },
      easySolved: { type: Number, default: 0 },
      mediumSolved: { type: Number, default: 0 },
      hardSolved: { type: Number, default: 0 },

      activeDays: { type: Number, default: 0 },
    },
    topicAnalysis: [{ _id: false, topic: String, count: Number }],
    heatmap: [{ _id: false, date: Date, count: Number }],
    // Highest contest rating ever seen for this handle. Only goes up, so a
    // bad contest never takes away a milestone the student already reached.
    peakRating: { type: Number, default: null },
    contestBadge: { type: String, default: null }, // LeetCode: Knight, Guardian. Codeforces: Pupil, Expert...
    // LeetCode only: the rank (see contestBadges.js) of the best badge ever seen
    // for this handle. LeetCode takes badges away; this only goes up.
    peakBadge: { type: Number, default: 0 },
    contestHistory: [
      {
        title: String,
        startTime: Date,
        rating: Number,
        ranking: Number,
        problemsSolved: Number,
        totalProblems: Number,
      },
    ],
    recentAcSubmissions: [
      {
        id: String,
        title: String,
        titleSlug: String,
        solvedAt: Date,
      },
    ],
    lastSyncedAt: Date,
    syncStatus: {
      type: String,
      enum: ["success", "failed", "pending"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  },
);
platformProfileSchema.index({ userId: 1, platform: 1 }, { unique: true });
export const PlatformProfile = mongoose.model(
  "PlatformProfile",
  platformProfileSchema,
);

export const User = mongoose.model("User", userSchema);
