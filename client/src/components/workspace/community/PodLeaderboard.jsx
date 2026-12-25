import { useEffect, useState, useContext } from "react";
import { Link } from "react-router-dom";
import { fetchPodLeaderboard } from "../../../api/leaderboard.api.js";
import { getMilestoneLevels } from "../../../api/milestones.api.js";
import { UserContext } from "../../../context/UserContext";
import { batchLabel, batchOptions } from "../../../lib/batch.js";
import PageHeader from "../../PageHeader";
import Tabs from "../../Tabs";
import StudentName from "../../milestones/StudentName";

const METRICS = [
  { id: "questions", label: "Questions" },
  { id: "peakRating", label: "Peak rating" },
  { id: "rating", label: "Current rating" },
  { id: "milestone", label: "Milestone" },
];

const PAGE = 25;

const select =
  "bg-card border border-transparent text-foreground/85 rounded-lg px-3 py-2 text-sm outline-none focus:border-brand";

function Row({ e, metric, highlight }) {
  const name = e.fullname || e.username;
  return (
    <tr data-level={e.badge?.level} className={`ms-row border-t border-border first:border-t-0 ${highlight ? "bg-brand/10" : "hover:bg-foreground/[0.03]"}`}>
      <td className="px-6 py-4 w-24 max-sm:px-4 max-sm:w-16">
        <span className={`font-semibold ${e.rank <= 3 ? "text-foreground" : "text-muted-foreground"}`}>
          {e.rank}
        </span>
      </td>
      <td className="py-4 min-w-0">
        <Link to={`/workspace/profile/${e.username}`} className="flex items-center min-w-0 font-medium">
          <StudentName name={name} level={e.badge?.level} />
        </Link>
        <span className="text-xs text-subtle-foreground">@{e.username}{e.graduationYear ? ` · ${batchLabel(e.graduationYear)}` : ""}</span>
      </td>
      <td className="px-6 py-4 text-right max-sm:px-4 font-bold text-foreground">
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
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Leaderboard">
        <div className="flex flex-wrap gap-2">
          <select aria-label="Batch" value={year} onChange={reset(setYear)} className={select}>
            <option value="">All batches</option>
            {batchOptions().map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Milestone" value={level} onChange={reset(setLevel)} className={select}>
            <option value="">All milestones</option>
            <option value="0">No milestone yet</option>
            {levels.map((l) => <option key={l.level} value={l.level}>{l.name}</option>)}
          </select>
        </div>
      </PageHeader>

      <Tabs label="Rank by" tabs={METRICS} value={metric} onChange={(id) => { setMetric(id); setPage(1); }} />

      {data?.me && (
        <div className="text-sm text-muted-foreground">
          You are <span className="font-semibold text-foreground">#{data.me.rank}</span> of {data.total} students with a verified LeetCode account.
        </div>
      )}
      {!data?.me && data && user?.role !== "admin" && (
        <p className="text-sm text-subtle-foreground">
          You're not on this board. <Link to="/workspace/profile" className="underline">Verify your LeetCode account</Link> to be ranked.
        </p>
      )}

      <div className="panel p-0 overflow-x-auto">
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
        <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-4 py-2 rounded-lg bg-card disabled:opacity-30 cursor-pointer">← Prev</button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="px-4 py-2 rounded-lg bg-card disabled:opacity-30 cursor-pointer">Next →</button>
        </div>
      )}
      {data && <p className="text-xs text-subtle-foreground text-center">Updated {new Date(data.updatedAt).toLocaleTimeString()}</p>}
    </div>
  );
}

export default PodLeaderboard;
