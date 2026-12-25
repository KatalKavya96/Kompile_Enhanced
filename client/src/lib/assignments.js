import { JUSPAY_PATH } from "./juspay";

export const PRIORITY = {
  direct: { label: "Asked in Juspay OA", className: "text-brand" },
  variation: { label: "Juspay variation", className: "text-foreground/85" },
  practice: { label: "Practice", className: "text-muted-foreground" },
};
export const DIFFICULTY = { easy: "text-success", medium: "text-warning", hard: "text-destructive" };

export const sectionPath = (section) => (section === "juspay-oa" ? JUSPAY_PATH : "/workspace/assignments");
export const inSection = (assignments, section) => assignments.filter((a) => a.section === section);

// Solved and total for the required problems in a list of assignments.
export function tally(assignments, keep = () => true) {
  const problems = assignments.filter((a) => !a.optional).flatMap((a) => a.problems).filter(keep);
  return {
    done: problems.filter((p) => p.completed).length,
    verified: problems.filter((p) => p.verified).length,
    total: problems.length,
  };
}
