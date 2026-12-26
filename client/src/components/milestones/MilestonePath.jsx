import { Check, Lock } from "lucide-react";
import { milestoneColor } from "../../lib/milestoneColor";
import { useEffectsEnabled } from "../../lib/milestoneEffects";
import MilestoneBadge from "./MilestoneBadge";
import "./milestonePath.css";

const UNDER = { awarded: "Achieved", next: "You're here", pending: "In review", locked: "Locked" };

// The five milestones as one road, joined up as far as the student has come.
// Picking one shows its requirements below.
export default function MilestonePath({ levels, picked, onPick }) {
  const effects = useEffectsEnabled();
  return (
    <ol className={`panel grid grid-cols-5 px-3 max-sm:px-1 ${effects ? "path-animated" : ""}`}>
      {levels.map(({ level, name, state }, i) => {
        const awarded = state === "awarded";
        const lit = level === picked;
        return (
          <li key={level} className="relative" style={{ "--at": i }}>
            {i > 0 && (
              <span aria-hidden="true" className="absolute right-1/2 top-[46px] h-1 w-full bg-foreground/10 max-sm:top-[36px]">
                {levels[i - 1].state === "awarded" && (
                  <span className="path-road block h-full" style={{ background: milestoneColor(levels[i - 1].level) }} />
                )}
              </span>
            )}
            <button
              type="button"
              aria-pressed={lit}
              aria-label={`${name}, ${UNDER[state]}`}
              onClick={() => onPick(level)}
              className="group relative z-10 flex w-full cursor-pointer flex-col items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className={`relative flex size-[92px] items-center justify-center rounded-full border-2 bg-card transition-colors max-sm:size-[60px] ${lit ? "border-brand" : "border-transparent group-hover:border-foreground/20"}`}>
                <span className={awarded || state === "next" ? "path-badge" : ""}>
                  <MilestoneBadge level={level} size={66} className="max-sm:size-11" locked={!awarded} still />
                </span>
                {awarded && (
                  <span className="path-badge absolute bottom-0 right-0 flex size-6 items-center justify-center rounded-full border-2 border-card bg-success text-card max-sm:size-5">
                    <Check size={13} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className={`text-sm font-bold ${lit ? "" : "text-muted-foreground"}`}>M{level}</span>
              <span className={`-mt-1.5 flex items-center gap-1 text-xs max-sm:text-[11px] ${state === "next" ? "font-semibold text-brand" : "text-muted-foreground"}`}>
                {state === "locked" && <Lock size={11} aria-hidden="true" />}{UNDER[state]}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
