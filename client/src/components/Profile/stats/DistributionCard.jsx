import Card from "./Card.jsx";
import Rows from "./Rows.jsx";
import { PLATFORMS } from "./platforms.js";

const RADIUS = 48;
const LENGTH = 2 * Math.PI * RADIUS;

function Donut({ total, segments }) {
  const counted = segments.reduce((sum, { count }) => sum + count, 0);
  let start = 0;
  return (
    <svg viewBox="0 0 116 116" className="size-28 shrink-0" aria-hidden="true">
      <circle cx="58" cy="58" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="8" />
      {segments.filter(({ count }) => count).map(({ label, count, color }) => {
        const size = (count / counted) * LENGTH;
        const offset = -start;
        start += size;
        return (
          <circle
            key={label} cx="58" cy="58" r={RADIUS} fill="none" stroke={color} strokeWidth="8"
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
  leetcode: "LeetCode, by difficulty",
  codeforces: "Codeforces, by problem rating",
};

export default function DistributionCard({ distribution }) {
  return (
    <Card title="Question distribution">
      {!distribution.length && <p className="text-sm text-subtle-foreground">No {PLATFORMS.leetcode.name} or {PLATFORMS.codeforces.name} data yet.</p>}
      <div className="divide-y divide-border">
        {distribution.map(({ key, total, segments }) => (
          <div key={key} className="py-6 first:pt-0 last:pb-0">
            <h3 className="mb-4 text-xs text-subtle-foreground">{HEADINGS[key]}</h3>
            <div className="flex items-center gap-7">
              <Donut total={total} segments={segments} />
              <Rows rows={segments.map(({ label, count, color }) => ({ label, value: count, color }))} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
