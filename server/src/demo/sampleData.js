import mongoose from "mongoose";
import { User, PlatformProfile } from "../models/user.models.js";
import { HandleClaim } from "../models/handleClaim.models.js";
import { ContestEvent } from "../models/contestEvent.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { Resource } from "../models/resource.models.js";
import { EventScore, MilestoneAward, MilestoneEvent, MilestoneSubmission } from "../models/milestone.models.js";
import { Announcement } from "../models/announcement.models.js";
import { Sheet } from "../models/sheet.models.js";
import { SheetQuestion } from "../models/sheetQuestion.models.js";
import { AssignmentProgress } from "../models/assignmentProgress.models.js";
import { UserSheetProgress } from "../models/userSheetProgress.models.js";
import { evaluateUserMilestones, getMilestoneLevels } from "../services/milestone.service.js";
import { scorePercent } from "../services/heldScore.service.js";
import { requiredKeys } from "../config/assignments.js";
import { recomputeUserStats } from "../services/userStats.service.js";

export const DEMO_PASSWORD = "kompile-demo";
const DOMAIN = "nst.rishihood.edu.in";
const DAY = 24 * 60 * 60 * 1000;

// name, group, questions, peak rating, days since last active, M1 contest %, milestones awarded (or "pending" for M1)
const STUDENTS = [
  ["Demo Student", "Group A", 214, 1540, 0, 82, 0],
  ["Tara Bose", "Group B", 655, 2140, 0, 97, 5],
  ["Arjun Rao", "Group C", 548, 1915, 1, 94, 4],
  ["Aarav Mehta", "Group A", 412, 1712, 0, 91, 3],
  ["Diya Nair", "Group A", 288, 1634, 1, 78, 2],
  ["Kabir Singh", "Group B", 176, 1480, 2, 74, "pending"],
  ["Ishaan Gupta", "Group B", 158, 1395, 5, 52, 0],
  ["Meera Iyer", "Group B", 121, 1420, 1, null, 0],
  ["Rohan Das", "Group C", 64, null, 19, null, 0],
  ["Sara Khan", "Group C", 331, 1588, 0, 88, 1],
  ["Vihaan Reddy", "Group C", 37, null, 32, null, 0],
  ["Riya Kapoor", "Group A", 131, 1310, 9, 76, 0],
];
// Students an admin can't judge yet: name, group, then what is wrong.
const STUCK = [
  ["Aditi Menon", "Group A", "unverified"],
  ["Neel Shah", "Group B", "typo"],
  ["Pooja Verma", "Group C", "setup"],
  ["Yash Patil", "Group A", "stale"],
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
    contestBadge: peakRating >= 2100 ? "Guardian" : peakRating >= 1850 ? "Knight" : null,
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
    topicAnalysis: [["Array", 0.5], ["String", 0.22], ["Hash Table", 0.2], ["Dynamic Programming", 0.14], ["Tree", 0.12],
      ["Math", 0.11], ["Matrix", 0.08], ["Binary Search", 0.07], ["Prefix Sum", 0.06], ["Sliding Window", 0.05], ["Design", 0.04], ["Graph Theory", 0.03]]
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

// The more questions a student has solved, the further into the assignments.
// Portal problems are self-reported, and so is every fourth LeetCode one. Two were
// solved each day up to yesterday, so some are due for revision.
function assignmentProgress(userId, questions) {
  const keys = [...requiredKeys].slice(0, Math.round(questions / 14));
  return {
    _id: userId,
    solved: Object.fromEntries(keys.map((key, i) => [key, {
      at: new Date(today() - (1 + Math.floor((keys.length - 1 - i) / 2)) * DAY),
      verified: key.startsWith("lc-") && i % 4 !== 3,
    }])),
  };
}

// Scores and sheets behind milestones 2 and up, so the page adds up.
async function meetRequirements(userId, top, score, adminId) {
  const levels = await getMilestoneLevels();
  for (const { level, criteria } of levels.filter((l) => l.level > 1 && l.level <= top)) {
    for (const { type, eventKind: kind, sheetSlug } of criteria) {
      if (type === "event_score") {
        const event = await MilestoneEvent.findOneAndUpdate(
          { level, kind },
          { $setOnInsert: { title: `M${level} ${kind} (sample)`, heldAt: new Date(today() - 3 * DAY), maxScore: 100, createdBy: adminId } },
          { upsert: true, returnDocument: "after" },
        );
        await EventScore.create({ eventId: event._id, userId, level, kind, score, percent: score, enteredBy: adminId });
      }
      if (type === "sheet_complete") {
        const sheet = await Sheet.findOne({ slug: sheetSlug });
        const questions = await SheetQuestion.find({ sheetId: sheet._id }).select("_id").lean();
        await UserSheetProgress.insertMany(questions.map((q) => ({ userId, sheetId: sheet._id, questionId: q._id, completed: true })));
      }
    }
  }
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

    const retest = await MilestoneEvent.create({
      level: 1, kind: "contest", title: "M1 contest 2 (sample)", heldAt: new Date(today() - 5 * DAY), maxScore: 100, createdBy: admin._id,
    });
    // Milestone 1 has a next date; the others show "Date to be announced".
    await MilestoneEvent.create({
      level: 1, kind: "contest", title: "M1 contest 3 (sample)", heldAt: new Date(today().getTime() + 21 * DAY + 4.5 * 60 * 60 * 1000), hasStartTime: true, maxScore: 100, createdBy: admin._id,
    });
    const oaMocks = await MilestoneEvent.create([60, 60, 80].map((maxScore, i) => ({
      kind: "oa", title: `Mock OA ${i + 1} (sample)`, heldAt: new Date(today() - (9 - 3 * i) * DAY), resultsFinal: true, maxScore, createdBy: admin._id,
    })));

    for (const [name, group, questions, peak, idle, score, awarded] of STUDENTS) {
      const handle = `kompile-demo-${slug(name).split(".")[0]}`;
      const user = await account(name, {
        education: { graduationYear: 2028 },
        connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified: true, verifiedAt: new Date() }],
      });
      await HandleClaim.create({ platform: "leetcode", handleKey: handle, handle, userId: user._id });
      await PlatformProfile.create(leetcodeProfile(user._id, handle, questions, peak, idle));
      await AssignmentProgress.create(assignmentProgress(user._id, questions));
      await recomputeUserStats(user._id);
      await RosterEntry.create({ email: user.email, fullname: name, group, graduationYear: 2028, enrollmentNo: `99990100${String(STUDENTS.findIndex(([n]) => n === name) + 1).padStart(2, "0")}` });
      if (score !== null) {
        await EventScore.create({ eventId: contest._id, userId: user._id, level: 1, kind: "contest", score, percent: score, attendance: "present", enteredBy: admin._id });
      }
      if (score) {
        const second = Math.max(0, score - 25);
        await EventScore.create({ eventId: retest._id, userId: user._id, level: 1, kind: "contest", score: second, percent: second, enteredBy: admin._id });
        // Everyone takes the first in class, misses the second and takes the third at home.
        for (const [i, percent] of [score - 12, 0, score - 7].entries()) {
          const oaScore = Math.round((percent / 100) * oaMocks[i].maxScore);
          await EventScore.create({
            eventId: oaMocks[i]._id, userId: user._id, kind: "oa", score: oaScore, percent: scorePercent(oaScore, oaMocks[i].maxScore),
            attendance: ["present", "absent", "home"][i], enteredBy: admin._id,
          });
        }
      }
      if (awarded) {
        const status = awarded === "pending" ? "pending" : "approved";
        if (status === "approved") await meetRequirements(user._id, awarded, score, admin._id);
        const { levels } = await evaluateUserMilestones(user._id);
        for (const snapshot of levels.slice(0, status === "approved" ? awarded : 1)) {
          const { level } = snapshot;
          const submission = await MilestoneSubmission.create({ userId: user._id, level, status, snapshot });
          if (status === "approved") {
            await MilestoneAward.create({ userId: user._id, level, submissionId: submission._id, approvedBy: admin._id });
          }
        }
      }
    }
    for (const [name, group, problem] of STUCK) {
      const handle = `kompile-demo-${slug(name).split(".")[0]}`;
      const isVerified = problem === "stale";
      const user = await account(name, {
        education: { graduationYear: 2028 },
        ...(problem === "setup"
          ? { onboardingCompletedAt: null }
          : { connectedPlatforms: [{ platform: "leetcode", username: handle, isVerified, notFoundAt: problem === "typo" ? today() : null }] }),
      });
      if (isVerified) {
        await PlatformProfile.create({ ...leetcodeProfile(user._id, handle, 92, null, 12), lastSyncedAt: new Date(today() - 6 * DAY) });
        await recomputeUserStats(user._id);
      }
      await RosterEntry.create({ email: user.email, fullname: name, group, graduationYear: 2028 });
    }
    await RosterEntry.insertMany(
      NOT_JOINED.map(([name, group]) => ({ email: emailOf(name), fullname: name, group, graduationYear: 2028 })),
    );
    await Resource.create({
      category: "external", title: "LeetCode Top Interview 150", url: "https://leetcode.com/studyplan/top-interview-150/", createdBy: admin._id,
    });
    await Announcement.create({ text: "OA 3 is on Saturday at 10 AM (sample).\nKeep your student ID with you.", createdBy: admin._id });
    await ContestEvent.insertMany(
      [["Weekly Contest (sample)", 2, "08:00"], ["Biweekly Contest (sample)", 8, "20:00"]].map(([event, days, time], i) => {
        const day = new Date(Date.now() + days * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const start = new Date(`${day}T${time}:00+05:30`);
        return { externalId: `sample:${i + 1}`, event, resource: "leetcode.com", host: "leetcode.com", href: "https://leetcode.com/contest/", start, end: new Date(start.getTime() + 90 * 60 * 1000), duration: 5400 };
      }),
    );
  } finally {
    await mongoose.disconnect();
  }
}
