import { CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import MilestoneBadge from "../milestones/MilestoneBadge";
import Card from "./stats/Card.jsx";

const day = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function progress({ type, current, target, unavailable }) {
  if (unavailable) return "Not set up yet";
  if (type === "event_score") return current == null ? `Needs ${target}%` : `${current}% of ${target}%`;
  return `${current ?? 0} / ${target}`;
}

// Only what is still missing; the Milestones page has the whole list.
function NextMilestone({ next }) {
  const left = next.criteria.filter((c) => !c.met);
  return (
    <Card title={`Left for ${next.name}`}>
      {left.length ? (
        <ul className="flex flex-col gap-3 text-sm">
          {left.map((c) => (
            <li key={c.label} className="flex justify-between gap-4">
              <span className="min-w-0 text-muted-foreground">{c.label}</span>
              <span className="shrink-0 font-semibold">{progress(c)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CheckCircle2 size={16} className="shrink-0 text-success" aria-hidden="true" />
          {next.criteria.length ? "Every requirement is met. An admin has to approve it." : "An admin approves this one."}
        </p>
      )}
    </Card>
  );
}

function Solved({ label, to, done, total }) {
  const name = to ? <Link to={to} className="hover:text-foreground">{label}</Link> : label;
  return (
    <li>
      <p className="flex justify-between gap-4 text-sm">
        <span className="text-muted-foreground">{name}</span>
        <span className="font-semibold">{done} / {total}</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
        <div className="h-full rounded-full bg-brand" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
    </li>
  );
}

function Practice({ practice, isOwner }) {
  return (
    <Card title="Problems solved">
      <ul className="flex flex-col gap-4">
        <Solved label="Juspay OA" to={isOwner && "/workspace/juspay-oa"} {...practice.juspay} />
        <Solved label="Assignments" to={isOwner && "/workspace/assignments"} {...practice.assignments} />
      </ul>
    </Card>
  );
}

function Earned({ awards }) {
  return (
    <Card title="Milestones earned">
      <ul className="flex flex-wrap gap-x-8 gap-y-4">
        {awards.map(({ level, awardedAt }) => (
          <li key={level} className="flex items-center gap-3 text-sm">
            <MilestoneBadge level={level} size={40} />
            <span><span className="block font-semibold">Milestone {level}</span><span className="text-xs text-subtle-foreground">{day(awardedAt)}</span></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// What matters to the pod. The server leaves out `next` and `practice` for
// anyone but the student and admins; earned milestones are public.
export default function PodCards({ milestone, isOwner }) {
  const { next, practice, awards } = milestone;
  if (!next && !practice && !awards.length) return null;
  return (
    <div className="mb-6 flex flex-col gap-6">
      {(next || practice) && (
        <div className="grid gap-6 @2xl:grid-cols-2">
          {next && <NextMilestone next={next} />}
          {practice && <Practice practice={practice} isOwner={isOwner} />}
        </div>
      )}
      {awards.length > 0 && <Earned awards={awards} />}
    </div>
  );
}
