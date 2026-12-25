const LABELS = {
  pending: "Score to be updated",
  missing: "No score recorded",
  not_eligible: "Not eligible",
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
        <li key={e._id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <span>
            {e.title} <span className="text-xs text-subtle-foreground">{heldOn(e.heldAt)}</span>
          </span>
          <span className="text-muted-foreground">
            {label(e) && <span className="text-xs text-subtle-foreground">{label(e)} · </span>}
            <span className="font-semibold text-foreground">{e.score ?? "NA"}/{e.maxScore}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default EventList;
