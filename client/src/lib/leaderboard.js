// What a student needs to pass the one above them, or null when that student
// isn't on this page of the list. Names are left out: a nudge, not a duel.
export function climb(me, entries, metric) {
  const at = entries.findIndex((e) => e.userId === me.userId);
  const above = entries.slice(0, Math.max(at, 0)).findLast((e) => e.rank < me.rank);
  if (!above) return null;
  // Needed, but maybe not enough: questions decide within a milestone.
  if (metric === "milestone" && above.milestone > me.milestone) return `To move up, you need Milestone ${me.milestone + 1}`;
  const rating = metric === "peakRating" || metric === "rating";
  const field = rating ? metric : "questions";
  const gap = above[field] - me[field] + 1;
  return `${gap} more ${rating ? "rating point" : "question"}${gap === 1 ? "" : "s"} to move up`;
}
