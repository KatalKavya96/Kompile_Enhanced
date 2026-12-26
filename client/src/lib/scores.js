// How a contest, mock or OA result reads, wherever it is shown.
const LABELS = {
  pending: "Score to be updated",
  missing: "No score recorded",
  not_eligible: "Not eligible",
  absent: "Absent",
  at_home: "Taken at home, doesn't count",
};

export const statusLabel = ({ status, waitingFor }) =>
  status === "not_eligible_yet"
    ? `Not eligible yet${waitingFor ? `, ${waitingFor} score to be updated` : ""}`
    : LABELS[status];

export const heldOn = (date) =>
  date ? new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date to be confirmed";

export const scorePath = (id) => `/workspace/scores/${id}`;

// Rounded like the server's percentages, so the two never disagree.
export const percentOf = ({ score, maxScore }) => (score == null ? null : Math.round((score / maxScore) * 10000) / 100);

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
