// How far a student is from the milestone after the one they hold, from the
// result of evaluateMilestones: the share of its requirements they have fully
// met. One in progress counts as not done, so percent is 100 only when all are
// met. It is null when the level has nothing to measure (an admin decides it).
// Private to the student, like the predicted milestone.
export function nextMilestone({ actual, levels }) {
  const next = levels.find((l) => !l.awarded);
  if (!next) return { actual, next: null, percent: null, tasks: [] };
  const { level, name, criteria: tasks } = next;
  const done = tasks.filter((t) => t.met).length;
  return { actual, next: { level, name }, percent: tasks.length ? Math.round((done / tasks.length) * 100) : null, tasks };
}
