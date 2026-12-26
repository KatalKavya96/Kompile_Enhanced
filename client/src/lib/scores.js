// How a contest, mock or OA result reads, wherever it is shown.
const LABELS = {
  pending: "Score to be updated",
  missing: "No score recorded",
  not_eligible: "Not eligible",
  absent: "Absent",
  at_home: "Home, doesn't count",
};

// Where a score came from. NA: the results don't say.
export const PLACES = { present: "Class", home: "Home", unknown: "NA", absent: "Absent" };

// The server takes 16 KB at a time, which 200 emails with attendance go over.
const BATCH = 100;
export const inBatches = (rows) =>
  Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) => rows.slice(i * BATCH, (i + 1) * BATCH));

export const statusLabel = ({ status, waitingFor }) =>
  status === "not_eligible_yet"
    ? `Not eligible yet${waitingFor ? `, ${waitingFor} score to be updated` : ""}`
    : LABELS[status];

export const heldOn = (date) =>
  date ? new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date to be confirmed";

// What goes under a title: the date and, for a score, where it was taken.
export const heldLine = (event) => [heldOn(event.heldAt), event.status === "scored" && PLACES[event.attendance]].filter(Boolean).join(" · ");

export const scorePath = (id) => `/workspace/scores/${id}`;

// Rounded like the server's percentages, so the two never disagree.
export const percentOf = ({ score, maxScore }) => (score == null ? null : Math.round((score / maxScore) * 10000) / 100);

// Marks still needed to pass, 0 once passed. Null when the score doesn't count
// or there is no pass mark.
export function marksShort({ status, score, maxScore, summary }) {
  if (status !== "scored" || summary.passMark == null) return null;
  // The tiny step back keeps 0.7 * 10 from needing 8 marks.
  return Math.max(0, Math.ceil((summary.passMark / 100) * maxScore - score - 1e-9));
}

// How this score compares with the attempt before it of the same kind, in
// percentage points. Only attempts that count are compared, so an absence or a
// score from home never reads as a drop. Null when there is nothing to compare.
export function changeSince(event, events) {
  if (event.status !== "scored") return null;
  const before = events.slice(0, events.indexOf(event)).findLast((e) => e.kind === event.kind && e.status === "scored");
  return before ? { points: Math.round((percentOf(event) - percentOf(before)) * 100) / 100, from: before } : null;
}

// The scores from the server as the groups on the Scores page, without empty
// ones. Each event carries the pass mark and totals of its kind.
export function scoreGroups({ milestones, oa }) {
  const groups = milestones.map(({ level, name, kinds, events }) => ({
    id: `m${level}`,
    level,
    title: name,
    events: events.map((e) => ({ ...e, about: `${name} ${e.kind}`, summary: kinds.find((k) => k.kind === e.kind) })),
  }));
  groups.push({
    id: "oa",
    level: null,
    title: "Juspay mock OAs",
    events: oa.events.map((e) => ({ ...e, about: "Juspay mock OA", summary: { ...oa, passMark: null } })),
  });
  return groups.filter((g) => g.events.length);
}

// The one to open first: the latest with a score, or else the first listed.
export function latestScored(events) {
  const scored = events.filter((e) => e.score != null);
  return scored.sort((a, b) => new Date(b.heldAt ?? 0) - new Date(a.heldAt ?? 0))[0] ?? events[0];
}
