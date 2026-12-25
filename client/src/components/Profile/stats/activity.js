const DAY = 24 * 60 * 60 * 1000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);

// The last 12 months as separate month blocks. Each block is a list of weeks,
// and each week has seven slots, Sunday first, with null for days outside the
// month. Days are UTC, the way the server stores them.
export function monthBlocks(heatmap, now = Date.now()) {
  const counts = new Map(heatmap.map(({ date, count }) => [iso(date), count]));
  const today = new Date(now);
  const lastDay = iso(now);

  return Array.from({ length: 12 }, (_, i) => {
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + i, 1));
    const weeks = [];
    for (let day = first; day.getUTCMonth() === first.getUTCMonth() && iso(day) <= lastDay; day = new Date(day.getTime() + DAY)) {
      if (!weeks.length || day.getUTCDay() === 0) weeks.push(Array(7).fill(null));
      const date = iso(day);
      weeks.at(-1)[day.getUTCDay()] = { date, count: counts.get(date) || 0 };
    }
    return { label: first.toLocaleDateString("en", { month: "short", timeZone: "UTC" }), weeks };
  });
}

// A streak is still current if the student was active today or yesterday, so
// it doesn't drop to zero every morning.
export function activitySummary(months, now = Date.now()) {
  const days = months.flatMap(({ weeks }) => weeks.flat().filter(Boolean));
  let submissions = 0;
  let maxStreak = 0;
  let run = 0;
  let currentStreak = 0;
  const recent = new Set([iso(now), iso(now - DAY)]);
  for (const { date, count } of days) {
    submissions += count;
    run = count ? run + 1 : 0;
    maxStreak = Math.max(maxStreak, run);
    if (count && recent.has(date)) currentStreak = run;
  }
  return { submissions, maxStreak, currentStreak };
}
