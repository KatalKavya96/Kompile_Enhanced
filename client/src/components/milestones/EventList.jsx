import { Link } from "react-router-dom";
import { heldOn, scorePath, statusLabel } from "../../lib/scores";

// Every contest and mock held, whether or not this student has a score. Set
// `linked` only on the student's own list: the Scores page shows their scores.
function EventList({ events, linked = false }) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {events.map((e) => (
        <li key={e._id} className="flex items-baseline justify-between gap-4">
          <span className="min-w-0">
            {linked ? <Link to={scorePath(e._id)} className="hover:text-brand hover:underline">{e.title}</Link> : e.title}{" "}
            <span className="text-xs text-subtle-foreground">{heldOn(e.heldAt)}</span>
            {statusLabel(e) && <span className="block text-xs text-subtle-foreground">{statusLabel(e)}</span>}
          </span>
          <span className="shrink-0 font-semibold">{e.score ?? "NA"}/{e.maxScore}</span>
        </li>
      ))}
    </ul>
  );
}

export default EventList;
