import { useEffect, useMemo, useRef } from "react";
import Card from "./Card.jsx";
import { activitySummary, monthBlocks } from "./activity.js";

const shade = (count) => `var(--heat-${count === 0 ? 0 : count < 2 ? 1 : count < 5 ? 2 : count < 10 ? 3 : 4})`;

export default function ActivityCard({ heatmap, className }) {
  const months = useMemo(() => monthBlocks(heatmap), [heatmap]);
  const { submissions, maxStreak, currentStreak } = useMemo(() => activitySummary(months), [months]);
  const scroller = useRef(null);

  // Start at the newest month; older ones are to the left.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [months]);

  return (
    <Card className={className}>
      <dl className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        {[["Submissions", submissions], ["Max streak", maxStreak], ["Current streak", currentStreak]].map(([label, value]) => (
          <div key={label} className="flex gap-1.5">
            <dt>{label}</dt>
            <dd className="font-bold text-foreground">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <div
        ref={scroller}
        tabIndex={0}
        role="img"
        aria-label={`${submissions} submissions in the last 12 months. Longest streak ${maxStreak} days.`}
        className="flex gap-3 overflow-x-auto pb-2"
      >
        {months.map(({ label, weeks }) => (
          <div key={label} className="shrink-0 text-center">
            <div className="flex gap-[3px]">
              {weeks.map((week, i) => (
                <div key={i} className="flex flex-col gap-[3px]">
                  {week.map((day, j) => (
                    <span
                      key={j}
                      className="size-[11px] rounded-[2px]"
                      style={day ? { background: shade(day.count) } : undefined}
                      title={day ? `${day.count} submissions on ${day.date}` : undefined}
                    />
                  ))}
                </div>
              ))}
            </div>
            <span className="mt-1.5 block text-xs text-subtle-foreground">{label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
