import { CheckCircle2, Circle } from "lucide-react";
import EventResult from "../../components/milestones/EventResult";

// What a milestone asks for, and which parts this student has met.
function Requirements({ criteria }) {
  if (!criteria?.length) return <p className="text-xs text-subtle-foreground">No automatic requirements for this level.</p>;
  return (
    <ul className="text-sm flex flex-col gap-1">
      {criteria.map((c) => (
        <li key={c.label} className="flex flex-wrap items-center gap-2">
          {c.met ? <CheckCircle2 size={14} className="text-success" /> : <Circle size={14} className="text-subtle-foreground" />}
          <span className="text-foreground/85">{c.label}</span>
          {c.type === "event_score"
            ? <EventResult passMark={c.target} highest={c.current} average={c.average} />
            : <span className="text-subtle-foreground">({c.current ?? "-"} / {c.target ?? "-"})</span>}
        </li>
      ))}
    </ul>
  );
}

export default Requirements;
