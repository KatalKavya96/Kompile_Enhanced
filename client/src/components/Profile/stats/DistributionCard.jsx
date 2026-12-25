import Card from "./Card.jsx";
import { PLATFORMS } from "./platforms.js";

const RADIUS = 48;
const LENGTH = 2 * Math.PI * RADIUS;

function Donut({ total, segments }) {
  const counted = segments.reduce((sum, { count }) => sum + count, 0);
  let start = 0;
  return (
    <svg viewBox="0 0 116 116" className="size-28 shrink-0" aria-hidden="true">
      <circle cx="58" cy="58" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="10" />
      {segments.filter(({ count }) => count).map(({ label, count, color }) => {
        const size = (count / counted) * LENGTH;
        const offset = -start;
        start += size;
        return (
          <circle
            key={label} cx="58" cy="58" r={RADIUS} fill="none" stroke={color} strokeWidth="10"
            strokeDasharray={`${size} ${LENGTH}`} strokeDashoffset={offset} transform="rotate(-90 58 58)"
          />
        );
      })}
      <text x="58" y="58" textAnchor="middle" dominantBaseline="central" fill="var(--foreground)" fontSize="24" fontWeight="700">
        {total}
      </text>
    </svg>
  );
}

const HEADINGS = {
  leetcode: ["DSA", "LeetCode, by difficulty"],
  codeforces: ["Competitive programming", "Codeforces, by problem rating"],
};

export default function DistributionCard({ distribution }) {
  return (
    <Card title="Question distribution">
      {!distribution.length && <p className="text-sm text-subtle-foreground">No {PLATFORMS.leetcode.name} or {PLATFORMS.codeforces.name} data yet.</p>}
      <div className="divide-y divide-border">
        {distribution.map(({ key, total, segments }) => (
          <div key={key} className="py-5 first:pt-0 last:pb-0">
            <h3 className="text-center font-semibold">{HEADINGS[key][0]}</h3>
            <p className="mb-4 text-center text-xs text-subtle-foreground">{HEADINGS[key][1]}</p>
            <div className="flex items-center gap-5">
              <Donut total={total} segments={segments} />
              <dl className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
                {segments.map(({ label, count, color }) => (
                  <div key={label} className="flex justify-between rounded-lg bg-foreground/5 px-3 py-1.5">
                    <dt className="font-medium" style={{ color }}>{label}</dt>
                    <dd className="font-bold">{count}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
