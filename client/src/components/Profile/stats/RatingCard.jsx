import { useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card from "./Card.jsx";
import PlatformLogo from "./PlatformLogo.jsx";
import { PLATFORMS } from "./platforms.js";

const day = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

// Round numbers on the axis, with some room above and below the line.
function axisTicks(history) {
  const values = history.map(({ rating }) => rating);
  const low = Math.min(...values) - 25;
  const high = Math.max(...values) + 25;
  const step = [50, 100, 200, 500].find((size) => (high - low) / size <= 6) || 1000;
  const ticks = [];
  for (let tick = Math.floor(low / step) * step; tick < high + step; tick += step) ticks.push(tick);
  return ticks;
}

// The heading shows the contest under the pointer, or the latest one.
export default function RatingCard({ ratings }) {
  const [platform, setPlatform] = useState(null);
  const [hovered, setHovered] = useState(null);
  const current = ratings.find(({ key }) => key === platform) || ratings[0];
  if (!current) {
    return (
      <Card title="Rating">
        <p className="text-sm text-subtle-foreground">The graph appears after two rated contests.</p>
      </Card>
    );
  }
  const { key, history } = current;
  const ticks = axisTicks(history);
  const contest = history[hovered] || history.at(-1);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start gap-x-8 gap-y-3">
        <div>
          <h2 className="text-base font-semibold text-muted-foreground">Rating</h2>
          <p className="text-2xl font-bold">{contest.rating}</p>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-muted-foreground">{day(contest.startTime)}</p>
          <p className="truncate font-semibold">{contest.title}</p>
          {contest.ranking && <p className="text-xs text-subtle-foreground">Rank {contest.ranking.toLocaleString()}</p>}
        </div>
        {ratings.length > 1 && (
          <div className="flex gap-1">
            {ratings.map((r) => (
              <button
                key={r.key}
                aria-pressed={r.key === key}
                aria-label={PLATFORMS[r.key].name}
                title={PLATFORMS[r.key].name}
                onClick={() => { setPlatform(r.key); setHovered(null); }}
                className={`cursor-pointer rounded-lg border p-2 ${r.key === key ? "border-brand bg-brand/10" : "border-border hover:bg-foreground/5"}`}
              >
                <PlatformLogo platform={r.key} className="size-4" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={history}
            margin={{ top: 4, right: 4, bottom: 0, left: -12 }}
            onMouseMove={({ activeTooltipIndex }) => setHovered(activeTooltipIndex == null ? null : Number(activeTooltipIndex))}
            onMouseLeave={() => setHovered(null)}
          >
            <defs>
              <linearGradient id="rating-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <XAxis dataKey="startTime" hide />
            <YAxis
              domain={[ticks[0], ticks.at(-1)]}
              ticks={ticks}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--subtle-foreground)", fontSize: 12 }}
            />
            <Tooltip content={() => null} cursor={{ stroke: "var(--input)" }} />
            <Area type="monotone" dataKey="rating" stroke="var(--brand)" strokeWidth={2.5} fill="url(#rating-fill)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
