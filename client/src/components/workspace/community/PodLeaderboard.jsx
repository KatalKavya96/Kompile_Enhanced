import { useEffect, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchPodLeaderboard } from "../../../api/leaderboard.api.js";
import { batchLabel, batchOptions } from "../../../lib/batch.js";
import { climb } from "../../../lib/leaderboard.js";
import PageHeader from "../../PageHeader";
import MilestoneBadge from "../../milestones/MilestoneBadge";
import StudentName from "../../milestones/StudentName";

const METRICS = [
  { id: "milestone", label: "Milestone", column: "questions" },
  { id: "questions", label: "Questions", column: "questions" },
  { id: "peakRating", label: "Peak rating", column: "peakRating" },
  { id: "rating", label: "Current rating", column: "rating" },
];

const COLUMNS = [
  { id: "questions", label: "Questions" },
  { id: "peakRating", label: "Peak rating" },
  { id: "rating", label: "Current rating" },
];

const LEVELS = [1, 2, 3, 4, 5];

const FILTERS = [
  { id: "year", label: "Batch", options: [{ value: "", label: "All batches" }, ...batchOptions()] },
  {
    id: "verified",
    label: "LeetCode account",
    options: [
      { value: "", label: "Any LeetCode" },
      { value: "true", label: "Verified" },
      { value: "false", label: "Not verified" },
    ],
  },
  {
    id: "minQuestions",
    label: "Questions solved",
    options: [{ value: "", label: "Any questions" }, ...[150, 250, 400].map((n) => ({ value: n, label: `${n}+ questions` }))],
  },
  {
    id: "minPeak",
    label: "Peak rating",
    options: [{ value: "", label: "Any peak rating" }, ...[1400, 1600, 1800, 2000].map((n) => ({ value: n, label: `Peak ${n}+` }))],
  },
];

const PAGE = 25;

function Select({ label, value, onChange, options, prefix }) {
  return (
    <label className="relative flex h-10 items-center rounded-lg bg-card text-sm focus-within:outline-2 focus-within:outline-brand">
      <span className={prefix ? "whitespace-nowrap pl-3.5 text-muted-foreground" : "sr-only"}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`h-full w-full cursor-pointer appearance-none bg-transparent pr-9 font-medium outline-none ${prefix ? "pl-1.5" : "pl-3.5"}`}>
        {options.map((o) => <option key={o.value} value={o.value} className="bg-card">{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" aria-hidden="true" />
    </label>
  );
}

function MilestoneButton({ active, onClick, count, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
        active ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
      <span className="text-xs font-normal text-muted-foreground">{count ?? ""}</span>
    </button>
  );
}

const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

function You({ me, total, filtered, hint }) {
  return (
    <section aria-label="Your place" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 py-5">
      <p className="text-4xl font-extrabold tracking-tight">#{me.rank}</p>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Your place among {count(total, "student")}{filtered ? " in this list" : ""}</p>
        {me.verified
          ? hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
          : <p className="mt-0.5 text-sm text-muted-foreground"><Link to="/workspace/profile" className="text-brand underline">Verify your LeetCode account</Link> so your questions count.</p>}
      </div>
    </section>
  );
}

function Row({ e, column, highlight }) {
  const name = e.fullname || e.username;
  return (
    <tr data-level={e.badge?.level} className={`ms-row border-t border-border ${highlight ? "bg-brand/10" : "hover:bg-foreground/[0.03]"}`}>
      <td className="px-6 py-4 w-24 max-sm:px-4 max-sm:w-14">
        <span className={`font-semibold ${e.rank && e.rank <= 3 ? "text-foreground" : "text-muted-foreground"}`}>
          {e.rank ?? "-"}
        </span>
      </td>
      <td className="py-4 max-w-0 w-full">
        <Link to={`/workspace/profile/${e.username}`} className="flex items-center min-w-0 font-medium">
          <StudentName name={name} level={e.badge?.level} admin={e.lccAdmin} />
        </Link>
        <span className="block text-xs text-subtle-foreground">
          <span className="break-words">@{e.username}{e.graduationYear ? ` · ${batchLabel(e.graduationYear)}` : ""}</span>
          {!e.verified && <span className="whitespace-nowrap text-warning"> · {e.leetcode ? "Not verified" : "No LeetCode yet"}</span>}
        </span>
      </td>
      {COLUMNS.map(({ id }) => (
        <td key={id} className={`whitespace-nowrap px-6 py-4 text-right max-sm:px-4 ${id === column ? "font-bold text-foreground" : "text-muted-foreground max-sm:hidden"}`}>
          {(id === "questions" && !e.leetcode ? null : e[id]) ?? "-"}
        </td>
      ))}
    </tr>
  );
}

function PodLeaderboard() {
  const [metric, setMetric] = useState("milestone");
  const [level, setLevel] = useState("");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setError(null);
    const chosen = Object.fromEntries(Object.entries({ ...filters, level }).filter(([, value]) => value !== ""));
    fetchPodLeaderboard({ metric, page, limit: PAGE, ...chosen })
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e?.response?.data?.message || "Couldn't load the leaderboard"));
    return () => { live = false; };
  }, [metric, level, filters, page]);

  // Any new choice starts again from the first page.
  const pick = (set) => (value) => { set(value); setPage(1); };
  const pickLevel = pick(setLevel);
  const chosenFilters = Object.values(filters).filter((value) => value !== "").length;
  const filtered = level !== "" || Object.values(filters).some((value) => value !== "");
  const clear = () => { setFilters({}); pickLevel(""); };

  const { column } = METRICS.find((m) => m.id === metric);
  const countOf = (lvl) => data && (data.counts.byLevel[lvl] ?? 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const meOnPage = data?.me && data.entries.some((e) => e.username === data.me.username);

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Leaderboard" />

      {data?.me?.rank && <You me={data.me} total={data.total} filtered={filtered} hint={climb(data.me, data.entries, metric)} />}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div role="group" aria-label="Milestone" className="relative flex max-w-full gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
            <MilestoneButton active={level === ""} onClick={() => pickLevel("")} count={data?.counts.all}>Everyone</MilestoneButton>
            {LEVELS.map((lvl) => (
              <MilestoneButton key={lvl} active={level === lvl} onClick={() => pickLevel(lvl)} count={countOf(lvl)}>
                <MilestoneBadge level={lvl} size={22} still />
                <span><span className="sr-only">Milestone </span><span aria-hidden="true">M</span>{lvl}</span>
              </MilestoneButton>
            ))}
            <MilestoneButton active={level === 0} onClick={() => pickLevel(0)} count={countOf(0)}>None yet</MilestoneButton>
          </div>
          <div className="flex gap-2 max-sm:w-full max-sm:[&>label]:flex-1">
            <Select prefix label="Rank by" value={metric} onChange={pick(setMetric)} options={METRICS.map((m) => ({ value: m.id, label: m.label }))} />
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-card px-3.5 text-sm font-medium"
            >
              <SlidersHorizontal size={15} aria-hidden="true" /> Filters{chosenFilters > 0 && <span className="text-brand">{chosenFilters}</span>}
            </button>
          </div>
        </div>
        {open && (
          <div className="flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2">
            {FILTERS.map(({ id, label, options }) => (
              <Select key={id} label={label} value={filters[id] ?? ""} onChange={(value) => pick(setFilters)({ ...filters, [id]: value })} options={options} />
            ))}
          </div>
        )}
        {filtered && (
          <button type="button" onClick={clear} className="w-fit cursor-pointer py-1 text-sm text-muted-foreground underline hover:text-foreground">
            Clear filters
          </button>
        )}
      </div>

      <div className="panel p-0 overflow-x-auto">
        {error ? (
          <p className="p-8 text-center text-destructive text-sm">{error}</p>
        ) : !data ? (
          <p className="p-8 text-center text-subtle-foreground text-sm animate-pulse">Loading...</p>
        ) : !data.entries.length ? (
          <p className="p-8 text-center text-subtle-foreground text-sm">
            {filtered ? "No one matches these filters yet." : "No one here yet."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-subtle-foreground">
              <tr>
                <th className="px-6 py-3 text-left font-medium max-sm:px-4">Rank</th>
                <th className="py-3 text-left font-medium">Student</th>
                {COLUMNS.map(({ id, label }) => (
                  <th key={id} className={`whitespace-nowrap px-6 py-3 text-right font-medium max-sm:px-4 ${id === column ? "text-foreground" : "max-sm:hidden"}`}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <Row key={e.userId} e={e} column={column} highlight={e.username === data.me?.username} />
              ))}
              {data.me && !meOnPage && <Row e={data.me} column={column} highlight />}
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
