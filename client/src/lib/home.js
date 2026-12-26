// What the home page says about a student, from GET milestones/me/home.
import { countdownTo } from "./contests";

const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

// How far one requirement is from done, in its own unit, or null.
function gap(task) {
  if (task.type === "event_score") return task.marksLeft ? count(task.marksLeft, "mark") : null;
  if (task.current == null || !task.target) return null;
  if (task.type === "questions_total") return count(task.target - task.current, "question");
  if (task.type === "peak_rating") return count(task.target - task.current, "rating point");
  return null;
}

// The one line a student should take away from the page.
export function headline({ progress, canSubmit, waitingForReview }, unverified) {
  if (unverified) return "Verify LeetCode to get started";
  const { next, tasks } = progress;
  if (!next) return "You've passed every milestone";
  if (waitingForReview) return `${next.name} is waiting for review`;
  if (canSubmit) return `You're ready for ${next.name}`;
  const left = tasks.filter((t) => !t.met);
  if (!left.length) return `Next: ${next.name}`;
  const away = left.length === 1 && gap(left[0]);
  return away ? `${away} away from ${next.name}` : `${count(left.length, "step")} left to ${next.name}`;
}

// The bar under a requirement: how full it is, and where the pass mark sits
// when that isn't the end. Null for requirements that aren't counted.
export function taskBar({ type, current, target }) {
  if (type === "event_score") return { filled: current ?? 0, mark: target };
  if (!["questions_total", "peak_rating", "sheet_complete"].includes(type) || !target) return null;
  return { filled: Math.min(100, ((current ?? 0) / target) * 100), mark: null };
}

// Nearest first, and those without a date last. Only the first can be large.
export const nearestFirst = (events) =>
  [...events].sort((a, b) => (a.heldAt ? countdownTo(a).getTime() : Infinity) - (b.heldAt ? countdownTo(b).getTime() : Infinity) || 0);
