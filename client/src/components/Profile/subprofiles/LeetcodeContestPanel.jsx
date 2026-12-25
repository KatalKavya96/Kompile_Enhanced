import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

const formatDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", year: "2-digit" });

function Stat({ label, value, accent }) {
  return (
    <div className="flex flex-col items-center px-3">
      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide text-center">{label}</span>
      <span className={`text-2xl font-bold mt-1 ${accent || "text-foreground"}`}>{value ?? "-"}</span>
    </div>
  );
}

// Peak rating, rank, contest title, the rating graph and badges.
function LeetcodeContestPanel({ profile }) {
  const history = profile?.contestHistory || [];
  const badges = profile?.badges || [];
  const stats = profile?.stats || {};
  const data = history.map((h) => ({ ...h, label: formatDate(h.startTime) }));

  return (
    <div className="flex flex-col gap-3">
      <div className="w-full bg-card rounded-xl border border-border p-4 text-foreground flex flex-wrap justify-around gap-y-3">
        <Stat label="Peak rating" value={profile?.peakRating ?? "-"} accent="text-brand" />
        <Stat label="Contest title" value={profile?.contestBadge || "-"} />
        <Stat
          label="Global contest rank"
          value={stats.globalRanking ? stats.globalRanking.toLocaleString() : "-"}
        />
        <Stat label="Top" value={stats.topPercentage != null ? `${stats.topPercentage}%` : "-"} />
        <Stat label="Profile rank" value={stats.ranking ? stats.ranking.toLocaleString() : "-"} />
      </div>

      <div className="w-full bg-card rounded-xl border border-border p-4 text-foreground">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Contest rating</h2>
        {data.length < 2 ? (
          <p className="text-subtle-foreground text-sm">The graph appears after two rated contests.</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <XAxis dataKey="label" tick={{ fill: "var(--subtle-foreground)", fontSize: 11 }} minTickGap={24} />
                <YAxis domain={["dataMin - 50", "dataMax + 50"]} tick={{ fill: "var(--subtle-foreground)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8 }}
                  labelStyle={{ color: "var(--muted-foreground)" }}
                  formatter={(value, _name, item) => [value, item.payload.title]}
                />
                {profile?.peakRating && (
                  <ReferenceLine y={profile.peakRating} stroke="var(--brand)" strokeDasharray="4 4" />
                )}
                <Line type="monotone" dataKey="rating" stroke="var(--brand)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {badges.length > 0 && (
        <div className="w-full bg-card rounded-xl border border-border p-4 text-foreground">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Badges <span className="text-subtle-foreground">({badges.length})</span>
          </h2>
          <div className="flex flex-wrap gap-3">
            {badges.map((b) => (
              <div key={b.id || b.name} title={b.name} className="w-14 flex flex-col items-center gap-1">
                {b.icon ? (
                  <img src={b.icon} alt={b.name} className="w-12 h-12 object-contain" loading="lazy" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-foreground/10" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default LeetcodeContestPanel;
