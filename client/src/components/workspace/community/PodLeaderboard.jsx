import { useEffect, useState, useContext } from "react";
import { Link } from "react-router-dom";
import { Award, Trophy } from "lucide-react";
import { fetchPodLeaderboard } from "../../../api/leaderboard.api.js";
import { getMilestoneLevels } from "../../../api/milestones.api.js";
import { UserContext } from "../../../context/UserContext";
import { milestoneColor } from "../../../lib/milestoneColor";

const METRICS = [
  { key: "questions", label: "Questions" },
  { key: "peakRating", label: "Peak rating" },
  { key: "rating", label: "Current rating" },
  { key: "milestone", label: "Milestone" },
];

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, i) => thisYear - 1 + i);
const PAGE = 25;

const select =
  "bg-card border border-border text-foreground/85 rounded-lg px-3 py-2 text-sm outline-none focus:border-brand";

function MilestonePill({ badge }) {
  if (!badge) return null;
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border"
      style={{ color: milestoneColor(badge.level), borderColor: milestoneColor(badge.level) }}
    >
      <Award size={11} /> M{badge.level}
    </span>
  );
}

function Row({ e, metric, highlight }) {
  const name = e.fullname || e.username;
  return (
    <tr className={`border-t border-border ${highlight ? "bg-brand/10" : "hover:bg-foreground/[0.03]"}`}>
      <td className="px-4 py-2.5 w-16">
        <span className={`font-bold ${e.rank <= 3 ? "text-warning" : "text-muted-foreground"}`}>
          {e.rank <= 3 && <Trophy size={13} className="inline mr-1 -mt-0.5" />}#{e.rank}
        </span>
      </td>
      <td className="px-4 py-2.5 min-w-0">
        <Link to={`/workspace/profile/${e.username}`} className="flex items-center gap-2 min-w-0">
          <span className="font-medium truncate" style={e.badge ? { color: milestoneColor(e.badge.level) } : undefined}>{name}</span>
          <MilestonePill badge={e.badge} />
        </Link>
        <span className="text-xs text-subtle-foreground">@{e.username}{e.graduationYear ? ` · ${e.graduationYear}` : ""}</span>
      </td>
      <td className="px-4 py-2.5 text-right font-bold text-foreground">
        {metric === "milestone" ? (e.value ? `M${e.value}` : "-") : e.value}
      </td>
    </tr>
  );
}

function PodLeaderboard() {
  const { user } = useContext(UserContext);
  const [metric, setMetric] = useState("questions");
  const [year, setYear] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(1);
  const [levels, setLevels] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getMilestoneLevels().then((r) => setLevels(r.data.levels)).catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    setError(null);
    fetchPodLeaderboard({ metric, page, limit: PAGE, ...(year ? { year } : {}), ...(level !== "" ? { level } : {}) })
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e?.response?.data?.message || "Couldn't load the leaderboard"));
    return () => { live = false; };
  }, [metric, year, level, page]);

  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const meOnPage = data?.me && data.entries.some((e) => e.username === data.me.username);

  return (
    <div className="p-6 max-sm:px-0 max-w-4xl mx-auto w-full text-foreground">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Leaderboard</h1>
          <p className="text-sm text-subtle-foreground mt-1">Only verified LeetCode accounts are ranked.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Batch" value={year} onChange={reset(setYear)} className={select}>
            <option value="">All batches</option>
            {YEARS.map((y) => <option key={y} value={y}>Batch {y}</option>)}
          </select>
          <select aria-label="Milestone" value={level} onChange={reset(setLevel)} className={select}>
            <option value="">All milestones</option>
            <option value="0">No milestone yet</option>
            {levels.map((l) => <option key={l.level} value={l.level}>{l.name}</option>)}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {METRICS.map((m) => (
          <button
            key={m.key}
            aria-pressed={metric === m.key}
            onClick={() => { setMetric(m.key); setPage(1); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
              metric === m.key ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {data?.me && (
        <div className="mb-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm flex justify-between">
          <span>Your rank</span>
          <span className="font-bold">#{data.me.rank} of {data.total}</span>
        </div>
      )}
      {!data?.me && data && user?.role !== "admin" && (
        <p className="mb-3 text-sm text-subtle-foreground">
          You're not on this board. <Link to="/workspace/profile" className="underline">Verify your LeetCode account</Link> to be ranked.
        </p>
      )}

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        {error ? (
          <p className="p-8 text-center text-destructive text-sm">{error}</p>
        ) : !data ? (
          <p className="p-8 text-center text-subtle-foreground text-sm animate-pulse">Loading...</p>
        ) : !data.entries.length ? (
          <p className="p-8 text-center text-subtle-foreground text-sm">No one here yet.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {data.entries.map((e) => (
                <Row key={e.userId} e={e} metric={metric} highlight={e.username === data.me?.username} />
              ))}
              {data.me && !meOnPage && <Row e={data.me} metric={metric} highlight />}
            </tbody>
          </table>
        )}
      </div>

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-4 mt-5 text-sm text-muted-foreground">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-4 py-2 rounded-lg bg-card border border-border disabled:opacity-30 cursor-pointer">← Prev</button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="px-4 py-2 rounded-lg bg-card border border-border disabled:opacity-30 cursor-pointer">Next →</button>
        </div>
      )}
      {data && <p className="mt-3 text-xs text-subtle-foreground text-center">Updated {new Date(data.updatedAt).toLocaleTimeString()}</p>}
    </div>
  );
}

export default PodLeaderboard;
