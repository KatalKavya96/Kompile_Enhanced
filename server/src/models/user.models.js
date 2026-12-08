import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const userSchema = new Schema(
  {
    avatar: {
      type: {
        url: String,
        localPath: String,
      },
      default: {
        url: `https://placehold.co/200x200`,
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
    refreshToken: {
      type: String,
    },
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
    country: {
      type: String,
      trim: true,
    },
    education: {
      institution: { type: String, trim: true },
      degree: { type: String, trim: true },
      branch: { type: String, trim: true },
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
          topic: { type: String },
          count: { type: Number, default: 0 },
        },
      ],
      languages: [
        {
          name: { type: String },
          percentage: { type: Number, default: 0 },
        },
      ],
      heatmap: [
        {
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
  if (!this.isModified("password")) return;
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
    },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_EXPIRY },
  );
};

userSchema.methods.generateRefreshToken = async function () {
  return jwt.sign(
    {
      _id: this._id,
    },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRY },
  );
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
    languages: [
      {
        name: String,
        percentage: Number,
        count: Number,
      },
    ],
    topicAnalysis: [{ topic: String, count: Number }],
    heatmap: [{ date: Date, count: Number }],
    // Highest contest rating ever seen for this handle. Only goes up, so a
    // bad contest never takes away a milestone the student already reached.
    peakRating: { type: Number, default: null },
    contestBadge: { type: String, default: null }, // Knight, Guardian
    badges: [
      { id: String, name: String, icon: String, earnedAt: Date },
    ],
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
