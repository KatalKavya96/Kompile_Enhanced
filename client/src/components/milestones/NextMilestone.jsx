import { CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import { milestoneColor } from "../../lib/milestoneColor";
import { formatTask } from "../../lib/nextMilestone";

const RADIUS = 20;
const LENGTH = 2 * Math.PI * RADIUS;

// The colour of the milestone the student holds now, grey before the first.
const heldColor = (level) => (level ? milestoneColor(level) : "var(--muted-foreground)");

// The student's initials, inside a ring that fills up to the next milestone.
// After the last milestone it stays full. `compact` puts the percentage where
// the initials are on phones, whose top bar has no room for the label.
export function ProgressAvatar({ initials, progress, compact = false }) {
  const color = progress && heldColor(progress.actual);
  const filled = progress && (progress.next ? progress.percent ?? 0 : 100);
  const inside = compact && progress?.percent != null ? `${progress.percent}%` : null;
  return (
    <span className="relative flex size-11 shrink-0 items-center justify-center">
      {progress && (
        <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="22" cy="22" r={RADIUS} stroke={color} opacity="0.22" />
          {filled > 0 && (
            <circle
              cx="22" cy="22" r={RADIUS} stroke={color}
              strokeLinecap={filled < 100 ? "round" : "butt"}
              strokeDasharray={`${(filled / 100) * LENGTH} ${LENGTH}`}
            />
          )}
        </svg>
      )}
      <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-hover text-xs font-bold text-primary-foreground">
        <span className={inside ? "max-sm:hidden" : undefined}>{initials}</span>
        {inside && <span className="text-[10px] sm:hidden">{inside}</span>}
      </span>
    </span>
  );
}

// "67% to M2", next to the ring.
export function ProgressLabel({ progress, className = "" }) {
  if (!progress?.next) return null;
  const { next, percent } = progress;
  return (
    <span className={`whitespace-nowrap text-sm text-muted-foreground ${className}`}>
      {percent == null ? "Next: " : <><b className="font-semibold text-foreground">{percent}%</b> to </>}
      M{next.level}
    </span>
  );
}

// What is done and what is left, inside the account menu.
export function ProgressDetails({ progress, onOpen }) {
  if (!progress?.next) return null;
  const { next, tasks } = progress;
  const done = tasks.filter((t) => t.met).length;
  return (
    <Link
      to="/workspace/milestones"
      onClick={onOpen}
      className="block px-4 py-3 transition-colors hover:bg-foreground/5 max-lg:rounded-lg max-lg:px-3"
    >
      <p className="flex justify-between gap-3 text-sm font-semibold text-foreground">
        {next.name}
        {tasks.length > 0 && <span className="font-normal text-muted-foreground">{done} of {tasks.length} done</span>}
      </p>
      {tasks.length ? (
        <ul className="mt-2 space-y-2">
          {tasks.map((task) => {
            const Icon = task.met ? CheckCircle2 : Circle;
            return (
              <li key={task.label} className="flex gap-2 text-xs text-foreground/85">
                <Icon size={14} className={`mt-px shrink-0 ${task.met ? "text-success" : "text-subtle-foreground"}`} aria-label={task.met ? "Done" : "Not done"} />
                <span>
                  {task.label}
                  {!task.met && <span className="block text-muted-foreground">{formatTask(task)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">An admin approves this one.</p>
      )}
      {tasks.length > 0 && done === tasks.length && (
        <p className="mt-2 text-xs text-muted-foreground">Everything is done. Open Milestones for the next step.</p>
      )}
    </Link>
  );
}
