import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import { taskBar } from "../../lib/home";
import { formatTask } from "../../lib/nextMilestone";
import MilestoneBadge from "../milestones/MilestoneBadge";

export function Task({ task, unverified }) {
  const Icon = task.met ? CheckCircle2 : Circle;
  const waits = unverified && ["questions_total", "peak_rating", "contest_badge"].includes(task.type);
  const bar = !task.met && !waits && taskBar(task);
  return (
    <li className="py-3.5">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="flex min-w-0 items-center gap-2.5 font-medium">
          <Icon size={16} className={`shrink-0 ${task.met ? "text-success" : "text-subtle-foreground"}`} role="img" aria-label={task.met ? "Done" : "Not done"} />
          {task.label}
        </span>
        <span className="shrink-0 text-right text-muted-foreground">{waits ? "After you verify" : formatTask(task)}</span>
      </div>
      {bar && (
        <div className="relative ml-[26px] mt-2.5 h-2 rounded-full bg-foreground/10" aria-hidden="true">
          <div className="h-full rounded-full bg-brand" style={{ width: `${bar.filled}%` }} />
          {bar.mark != null && <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${bar.mark}%` }} />}
        </div>
      )}
    </li>
  );
}

// What is left for the next milestone, and the student's place in their batch.
export default function Standing({ home, unverified }) {
  const { progress: { actual, next, tasks }, canSubmit, rank } = home;
  const level = next?.level ?? actual;
  const done = tasks.filter((t) => t.met).length;
  return (
    <section aria-labelledby="standing-title" className="panel flex flex-col">
      <Link to="/workspace/milestones" className="group flex items-center gap-4">
        <MilestoneBadge level={level} size={52} locked={Boolean(next)} still className="-ml-1.5" />
        <div className="min-w-0 flex-1">
          <h2 id="standing-title" className="text-lg font-bold leading-snug group-hover:text-brand">{next?.name ?? `Milestone ${level}`}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {!next ? "Achieved" : tasks.length ? `${done} of ${tasks.length} done` : "An admin approves this one"}
          </p>
        </div>
      </Link>
      <ul className="mt-3 flex-1">{tasks.map((task) => <Task key={task.label} task={task} unverified={unverified} />)}</ul>
      {canSubmit && (
        <Link to="/workspace/milestones" className="mb-5 mt-2 inline-flex items-center gap-2 self-start rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
          Send for review <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
      <Link to="/workspace/community" className="group mt-2 flex items-baseline justify-between gap-4 border-t border-border pt-4 text-sm">
        <span className="text-muted-foreground group-hover:text-foreground">Rank in your batch</span>
        {unverified || !rank
          ? <span className="text-muted-foreground">{unverified ? "After you verify" : "Not ranked yet"}</span>
          : <span className="text-muted-foreground"><b className="text-lg text-foreground">{rank.rank}</b> of {rank.total}</span>}
      </Link>
    </section>
  );
}
