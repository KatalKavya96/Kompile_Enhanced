import { useEffect, useSyncExternalStore } from "react";
import { getMyProgress } from "../api/milestones.api";

// The signed-in student's progress to their next milestone, for the top bar.
// Kept outside React so moving between pages doesn't ask the server again.
const FRESH_MS = 5 * 60 * 1000;
let saved = { userId: null, at: 0, progress: null };
const listeners = new Set();

function save(next) {
  saved = next;
  listeners.forEach((notify) => notify());
}
function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

// The Milestones page loads the same numbers, so it passes them on here.
export const setNextMilestone = (userId, progress) => save({ userId, at: Date.now(), progress });

// `pathname` makes each page change check whether the numbers are still fresh.
export function useNextMilestone(user, pathname) {
  const userId = user?.email && (user.onboardingComplete || user.role === "admin") ? user.id : null;
  useEffect(() => {
    if (!userId || (saved.userId === userId && Date.now() - saved.at < FRESH_MS)) return;
    // Claimed before the answer arrives, so two bars never ask twice. If it
    // fails the bar just has no ring until the next try.
    save({ userId, at: Date.now(), progress: saved.userId === userId ? saved.progress : null });
    getMyProgress()
      .then((res) => { if (saved.userId === userId) setNextMilestone(userId, res.data); })
      .catch(() => {});
  }, [userId, pathname]);
  const { userId: owner, progress } = useSyncExternalStore(subscribe, () => saved);
  return userId && owner === userId ? progress : null;
}

// Where a student stands on one requirement.
export function formatTask(task) {
  if (task.unavailable) return "Not set up yet";
  if (task.type === "event_score") {
    return task.current == null ? "No score yet" : `${task.current}%, needs ${task.target}%`;
  }
  if (task.type === "contest_badge") {
    if (!task.current) return "Not earned yet";
    return task.met ? task.current : `${task.current} so far`;
  }
  if (task.type === "admin_check") return task.met ? "Confirmed" : "An admin confirms this";
  return `${task.current ?? (task.type === "peak_rating" ? "-" : 0)} / ${task.target ?? "-"}`;
}
