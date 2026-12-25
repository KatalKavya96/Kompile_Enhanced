import mongoose from "mongoose";
import { User, PlatformProfile } from "../models/user.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { ContestEvent } from "../models/contestEvent.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { Resource } from "../models/resource.models.js";
import { EventScore, MilestoneAward, MilestoneEvent, MilestoneSubmission } from "../models/milestone.models.js";
import { evaluateUserMilestones } from "../services/milestone.service.js";
import { recomputeUserStats } from "../services/userStats.service.js";

export const DEMO_PASSWORD = "kompile-demo";
const DOMAIN = "nst.rishihood.edu.in";
const DAY = 24 * 60 * 60 * 1000;

// name, group, questions, peak rating, days since last active, M1 contest %, awarded
const STUDENTS = [
  ["Demo Student", "Group A", 214, 1540, 0, 82, false],
  ["Aarav Mehta", "Group A", 412, 1712, 0, 91, true],
  ["Diya Nair", "Group A", 288, 1634, 1, 78, true],
  ["Kabir Singh", "Group B", 176, 1480, 2, 74, "pending"],
  ["Ishaan Gupta", "Group B", 158, 1395, 5, 52, false],
  ["Meera Iyer", "Group B", 121, 1420, 1, null, false],
  ["Rohan Das", "Group C", 64, null, 19, null, false],
  ["Sara Khan", "Group C", 331, 1588, 0, 88, true],
  ["Vihaan Reddy", "Group C", 37, null, 32, null, false],
];
const NOT_JOINED = [["Anika Joshi", "Group A"], ["Dev Patel", "Group B"], ["Nisha Rao", "Group C"]];

const slug = (name) => name.toLowerCase().replace(" ", ".");
const emailOf = (name) => `${slug(name)}@${DOMAIN}`;
const today = () => new Date(new Date().setUTCHours(0, 0, 0, 0));

function leetcodeProfile(userId, handle, questions, peakRating, idleDays) {
  const heatmap = Array.from({ length: 150 }, (_, i) => i)
    .filter((i) => i >= idleDays && (i === idleDays || (i * 7 + questions) % 5 < 3))
    .map((i) => ({ date: new Date(today() - i * DAY), count: 1 + ((i * 3 + questions) % 6) }));
  const contests = peakRating ? 8 : 0;
  const rating = (i) => peakRating - 160 + i * 20 - (i === contests ? 25 : 0);
  return {
    userId,
    platform: "leetcode",
    handle,
    peakRating,
    heatmap,
    lastSyncedAt: new Date(),
    syncStatus: "success",
    stats: {
      totalQuestions: questions,
      easySolved: Math.round(questions * 0.42),
      mediumSolved: questions - Math.round(questions * 0.42) - Math.round(questions * 0.1),
      hardSolved: Math.round(questions * 0.1),
      contestRating: contests ? rating(contests) : 0,
      contestsAttended: contests,
      activeDays: heatmap.length,
    },
    languages: [
      { name: "C++", count: Math.round(questions * 0.8) },
      { name: "Python3", count: Math.round(questions * 0.2) },
    ],
    topicAnalysis: [["Array", 0.5], ["String", 0.22], ["Hash Table", 0.2], ["Dynamic Programming", 0.14], ["Tree", 0.12]]
      .map(([topic, share]) => ({ topic, count: Math.round(questions * share) })),
    contestHistory: Array.from({ length: contests }, (_, i) => ({
      title: `Weekly Contest ${480 + i}`,
      startTime: new Date(today() - (contests - i) * 7 * DAY),
      rating: rating(i + 1),
      ranking: 9000 - i * 500,
      problemsSolved: 2 + (i % 3),
      totalProblems: 4,
    })),
  };
}

export async function addSampleStudents() {
  await mongoose.connect(process.env.MONGO_URL);
  try {
    const account = (name, extra) =>
      User.create({
        email: emailOf(name),
        username: slug(name).replace(".", "-"),
        fullname: name,
        password: DEMO_PASSWORD,
        isEmailVerified: true,
        onboardingCompletedAt: new Date(),
        ...extra,
      });

    const admin = await account("Demo Admin", { role: "admin" });
    const contest = await MilestoneEvent.create({
      level: 1, kind: "contest", title: "M1 contest (sample)", heldAt: new Date(today() - 6 * DAY), maxScore: 100, createdBy: admin._id,
    });

    for (const [name, group, questions, peak, idle, score, awarded] of STUDENTS) {
      const handle = `kompile-demo-${slug(name).split(".")[0]}`;
      const user = await account(name, {
        education: { graduationYear: 2028 },
        connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: true, verifiedAt: new Date() }],
      });
      await HandleClaim.create({ platform: "leetcode", handleKey: handle, handle, userId: user._id });
      await PlatformProfile.create(leetcodeProfile(user._id, handle, questions, peak, idle));
      await recomputeUserStats(user._id);
      await RosterEntry.create({ email: user.email, fullname: name, group, graduationYear: 2028 });
      if (score !== null) {
        await EventScore.create({ eventId: contest._id, userId: user._id, level: 1, kind: "contest", score, percent: score, enteredBy: admin._id });
      }
      if (awarded) {
        const status = awarded === "pending" ? "pending" : "approved";
        const snapshot = (await evaluateUserMilestones(user._id)).levels[0];
        const submission = await MilestoneSubmission.create({ userId: user._id, level: 1, status, snapshot });
        if (status === "approved") {
          await MilestoneAward.create({ userId: user._id, level: 1, submissionId: submission._id, approvedBy: admin._id });
        }
      }
    }
    await RosterEntry.insertMany(
      NOT_JOINED.map(([name, group]) => ({ email: emailOf(name), fullname: name, group, graduationYear: 2028 })),
    );
    await Resource.create({
      category: "external", title: "LeetCode Top Interview 150", url: "https://leetcode.com/studyplan/top-interview-150/", createdBy: admin._id,
    });
    await ContestEvent.insertMany(
      [["leetcode.com", "Weekly Contest (sample)", 2], ["codeforces.com", "Codeforces Round (sample)", 4], ["codechef.com", "Starters (sample)", 6]]
        .map(([resource, event, days], i) => {
          const start = new Date(today().getTime() + days * DAY + 15 * 60 * 60 * 1000);
          return { externalId: i + 1, event, resource, host: resource, href: `https://${resource}/contest/`, start, end: new Date(start.getTime() + 2 * 60 * 60 * 1000), duration: 7200 };
        }),
    );
  } finally {
    await mongoose.disconnect();
  }
}
