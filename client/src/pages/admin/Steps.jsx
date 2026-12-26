import { stageName } from "../../lib/dropOff.js";
import { card, share } from "./ui.js";

// How many students reached each step of the milestones held so far.
function Steps({ steps, stages }) {
  const total = steps[0].count;
  const biggest = steps.reduce((max, s) => (s.lost > max.lost ? s : max));
  const outside = stages.filter((s) => s.outside);
  return (
    <section className={card} aria-label="Where the batch drops off">
      <h2 className="text-lg font-bold">
        {biggest.lost ? `Biggest drop: ${biggest.lost} of ${biggest.from} ${biggest.lostText}` : "Nobody has dropped off yet"}
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Percentages are of all {total} students. Attempts from home don&apos;t count.
      </p>
      <ol className="mt-7 flex flex-col gap-5">
        {steps.map((s) => (
          <li key={s.id} className="grid gap-x-6 gap-y-2 md:grid-cols-[13rem_1fr] md:items-center">
            <div className="flex items-baseline justify-between gap-4 text-sm md:block">
              <p className="font-medium">{s.label}</p>
              {s.lost > 0 && <p className="text-xs text-subtle-foreground md:mt-0.5">{s.lost} fewer</p>}
            </div>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="h-5 min-w-0.5 rounded-r bg-brand" style={{ width: `${total ? (s.count / total) * 100 : 0}%` }} />
              </div>
              <p className="w-24 shrink-0 text-right text-sm tabular-nums">
                <span className="font-bold">{s.count}</span> <span className="text-subtle-foreground">{share(s.count, total)}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
      {outside.map((s) => (
        <p key={s.id} className="mt-5 text-xs text-subtle-foreground">
          {s.outside} more sat the {stageName(s)} without passing the step before it, so they aren&apos;t counted there.
        </p>
      ))}
    </section>
  );
}

export default Steps;
