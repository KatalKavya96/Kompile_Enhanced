const LABELS = {
  pending: "Score to be updated",
  missing: "No score recorded",
  not_eligible: "Not eligible",
  absent: "Absent",
  at_home: "Taken at home, doesn't count",
};

const label = ({ status, waitingFor }) =>
  status === "not_eligible_yet"
    ? `Not eligible yet${waitingFor ? `, ${waitingFor} score to be updated` : ""}`
    : LABELS[status];

const heldOn = (date) =>
  date ? new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date to be confirmed";

// Every contest and mock held, whether or not this student has a score.
function EventList({ events }) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {events.map((e) => (
        <li key={e._id} className="flex items-baseline justify-between gap-4">
          <span className="min-w-0">
            {e.title} <span className="text-xs text-subtle-foreground">{heldOn(e.heldAt)}</span>
            {label(e) && <span className="block text-xs text-subtle-foreground">{label(e)}</span>}
          </span>
          <span className="shrink-0 font-semibold">{e.score ?? "NA"}/{e.maxScore}</span>
        </li>
      ))}
    </ul>
  );
}

export default EventList;
