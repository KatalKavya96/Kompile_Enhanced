// Default milestone levels, from the pod's 25 Nov 2026 benchmarks and the
// pass marks decided in December 2026: 70% of test cases for M1, 85% for the
// M2 AI mock. The seed only fills an empty collection; after that, admins change
// pass marks in the console.
// TODO(pod): M4 and M5 validation details are still being decided.
export const NEWTON_PASS_PERCENT = 70;
export const M2_MOCK_PASS_PERCENT = 85;
export const LEETCODE_150_SLUG = "leetcode-top-interview-150";

export const DEFAULT_MILESTONE_LEVELS = [
  {
    level: 1,
    name: "Milestone 1",
    color: "#22c55e",
    criteria: [
      { type: "questions_total", stage: "predicted", min: 150, label: "150+ LeetCode questions" },
      { type: "event_score", stage: "validation", eventKind: "contest", minPercent: NEWTON_PASS_PERCENT, label: "Newton M1 contest" },
    ],
  },
  {
    level: 2,
    name: "Milestone 2",
    color: "#3b82f6",
    criteria: [
      { type: "peak_rating", stage: "predicted", min: 1600, label: "LeetCode peak rating 1600+" },
      { type: "questions_total", stage: "predicted", min: 250, label: "250+ LeetCode questions" },
      { type: "event_score", stage: "validation", eventKind: "mock", minPercent: M2_MOCK_PASS_PERCENT, label: "Newton M2 AI mock" },
    ],
  },
  {
    level: 3,
    name: "Milestone 3",
    color: "#a855f7",
    criteria: [
      { type: "sheet_complete", stage: "predicted", sheetSlug: LEETCODE_150_SLUG, label: "LeetCode Top Interview 150 done" },
      { type: "questions_total", stage: "predicted", min: 400, label: "400+ LeetCode questions" },
      { type: "event_score", stage: "validation", eventKind: "contest", minPercent: NEWTON_PASS_PERCENT, label: "Newton M3 contest" },
      { type: "event_score", stage: "validation", eventKind: "mock", minPercent: NEWTON_PASS_PERCENT, label: "Newton M3 AI mock" },
    ],
  },
  {
    level: 4,
    name: "Milestone 4",
    color: "#f59e0b",
    criteria: [
      { type: "event_score", stage: "validation", eventKind: "mock", minPercent: NEWTON_PASS_PERCENT, label: "Newton contest or faculty mock" },
    ],
  },
  {
    level: 5,
    name: "Milestone 5",
    color: "#ef4444",
    // Five peer mock interviews, run by management outside LCC DSA; an admin
    // approves the level once they are done.
    criteria: [],
  },
];
