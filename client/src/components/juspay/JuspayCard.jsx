import { useEffect, useState } from "react";
import { ArrowRight, Target } from "lucide-react";
import { Link } from "react-router-dom";
import { getAssignments } from "../../api/assignments.api";
import { inSection, tally } from "../../lib/assignments";
import { DRIVE_LABEL, JUSPAY_PATH, driveIsOver } from "../../lib/juspay";
import Countdown from "./Countdown";
import GoldRing from "./GoldRing";

// Sends students to the Juspay OA tab until the drive is over. A new `version`
// makes it count the solved problems again.
export default function JuspayCard({ version = 0 }) {
  const over = driveIsOver();
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (over) return undefined;
    let active = true;
    // Without the count the card still does its job, so a failure stays quiet.
    getAssignments()
      .then(({ assignments }) => { if (active) setCount(tally(inSection(assignments, "juspay-oa"))); })
      .catch(() => {});
    return () => { active = false; };
  }, [over, version]);

  if (over) return null;
  const allDone = count && count.done === count.total;

  return (
    <GoldRing>
      <Link
        to={JUSPAY_PATH}
        className="group flex flex-wrap items-center gap-x-8 gap-y-5 rounded-[calc(var(--radius-xl)-2px)] bg-card px-7 py-6 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand max-sm:px-5"
      >
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-4">
          <Target size={28} className="shrink-0 text-[#8a6410] dark:text-[#f3cf6b]" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-snug">Juspay OA</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {DRIVE_LABEL}
              {count && <> · <span className="font-semibold text-foreground">{count.done} of {count.total}</span> solved</>}
            </p>
          </div>
        </div>
        <Countdown />
        <span className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground group-hover:bg-primary-hover">
          {allDone ? "Revise" : count?.done ? "Continue" : "Start solving"}
          <ArrowRight size={15} aria-hidden="true" />
        </span>
      </Link>
    </GoldRing>
  );
}
