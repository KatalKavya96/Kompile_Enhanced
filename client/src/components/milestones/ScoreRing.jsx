import { useEffect, useId, useRef, useState } from "react";

const RADIUS = 48;
const LENGTH = 2 * Math.PI * RADIUS;

// Cut, not rounded, so 69.96 never reads as a 70 pass. Averages arrive with
// two decimals.
const short = (percent) => Math.floor(percent * 10 + 1e-6) / 10;
const attemptPercent = ({ score, maxScore }) => `${Math.round((score / maxScore) * 10000) / 100}%`;

function Ring({ average, passMark = null, color }) {
  const text = average == null ? "NA" : `${short(average)}%`;
  return (
    <svg viewBox="0 0 116 116" className="size-28" aria-hidden="true">
      <circle cx="58" cy="58" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="8" />
      <circle
        cx="58" cy="58" r={RADIUS} fill="none" stroke={color} strokeWidth="8" transform="rotate(-90 58 58)"
        strokeDasharray={`${((average ?? 0) / 100) * LENGTH} ${LENGTH}`}
        className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
      />
      {passMark != null && (
        <line
          x1="58" x2="58" y1="2" y2="18" stroke="var(--foreground)" strokeWidth="2.5"
          transform={`rotate(${passMark * 3.6} 58 58)`}
        />
      )}
      <text x="58" y="52" textAnchor="middle" dominantBaseline="central" fill="var(--foreground)" fontSize={text.length > 4 ? 20 : 24} fontWeight="700">{text}</text>
      <text x="58" y="73" textAnchor="middle" dominantBaseline="central" fill="var(--muted-foreground)" fontSize="11">Average</text>
    </svg>
  );
}

// An average without the scores behind it, as classmates see it.
export function AverageRing({ label, average, color }) {
  return (
    <div role="img" aria-label={`${label} average: ${average}%`} className="shrink-0">
      <Ring average={average} color={color} />
    </div>
  );
}

// An average as a ring, with the pass mark as a line across it. Hovering,
// focusing or tapping it shows the scores behind the average.
export default function ScoreRing({ label, average, passMark = null, color, events }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const tipId = useId();
  const taken = events.filter((e) => e.status === "scored");

  // A tap has no "leave", so a tap elsewhere closes it.
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative shrink-0"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setOpen(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setOpen(false); }}
    >
      <button
        type="button"
        aria-label={`${label} average: ${average == null ? "no score yet" : `${average}%`}`}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="block cursor-pointer rounded-full"
      >
        <Ring average={average} passMark={passMark} color={color} />
      </button>
      {open && (
        <div id={tipId} role="tooltip" className="absolute left-0 top-full z-20 mt-2 w-64 max-w-[70vw] rounded-lg border border-border bg-popover px-4 py-3 text-xs text-popover-foreground shadow-lg">
          {taken.length ? (
            <>
              <ul className="flex flex-col gap-1.5">
                {taken.map((e) => (
                  <li key={e._id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate text-muted-foreground">{e.title}</span>
                    <span className="font-semibold">{attemptPercent(e)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between gap-3 border-t border-border pt-2"><span>Average</span><span className="font-semibold">{average}%</span></p>
              {taken.length < events.length && <p className="mt-1 text-subtle-foreground">Only scores that count are listed.</p>}
            </>
          ) : (
            <p className="text-muted-foreground">{events.length ? "No score yet, so there is no average." : "None held yet."}</p>
          )}
          {passMark != null && <p className="mt-1 text-subtle-foreground">The line on the ring is the {passMark}% pass mark. The highest score decides the pass.</p>}
        </div>
      )}
    </div>
  );
}
