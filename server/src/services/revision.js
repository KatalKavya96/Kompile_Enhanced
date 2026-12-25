// When a solved assignment problem should be solved again. Pure, so it is easy
// to test. A solved entry looks like { at, verified, revisions?: [Date] }.

// A problem comes back 3, 7 and 21 days after it was solved. Each wait is counted
// from the previous time it was done, so a late revision moves the later ones
// back instead of making them all due at once.
const WAITS = [3, 4, 14];
export const REVISIONS = WAITS.length;

const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Days since 1970 on India's calendar. Students' days start at midnight there,
// wherever the server runs.
export const indiaDay = (date) => Math.floor((new Date(date).getTime() + INDIA_OFFSET_MS) / DAY_MS);

export const lastDone = (entry) => entry.revisions?.at(-1) ?? entry.at;

// The day the next revision is due, or null once all of them are done.
export function dueDay(entry) {
  const wait = WAITS[entry.revisions?.length ?? 0];
  return wait === undefined ? null : indiaDay(lastDone(entry)) + wait;
}

export function isDue(entry, date) {
  const due = dueDay(entry);
  return due !== null && due <= indiaDay(date);
}

const revisedOn = (entry, date) => Boolean(entry.revisions?.length) && indiaDay(entry.revisions.at(-1)) === indiaDay(date);

// Marks today's revision done, or takes that back. Returns the same entry when
// there is nothing to change.
export function setRevised(entry, done, now) {
  if (done) return isDue(entry, now) ? { ...entry, revisions: [...(entry.revisions ?? []), now] } : entry;
  return revisedOn(entry, now) ? { ...entry, revisions: entry.revisions.slice(0, -1) } : entry;
}

// Adds an accepted LeetCode submission: it confirms the solve, and counts as the
// revision if one was due by then. Seeing the same submission again changes nothing.
export function addSubmission(entry, solvedAt) {
  if (!entry) return { at: solvedAt, verified: true };
  let next = entry;
  if (!entry.verified) next = { ...entry, verified: true, at: new Date(Math.min(new Date(entry.at), solvedAt)) };
  return setRevised(next, true, solvedAt);
}
