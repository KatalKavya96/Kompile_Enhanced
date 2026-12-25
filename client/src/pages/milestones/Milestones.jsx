import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import { CheckCircle2, Circle, Lock, Award, Clock, AlertTriangle } from "lucide-react";
import { getMyMilestones, submitMilestone } from "../../api/milestones.api.js";

function formatValue(c) {
  if (c.unavailable) return "Not set up yet";
  if (c.type === "event_score") return c.current == null ? "No score yet" : `Best ${c.current}% (need ${c.target}%)`;
  if (c.type === "peak_rating") return `${c.current ?? "-"} / ${c.target}`;
  return `${c.current ?? 0} / ${c.target ?? "-"}`;
}

function Criterion({ c }) {
  const Icon = c.met ? CheckCircle2 : Circle;
  return (
    <li className="flex items-center justify-between gap-3 py-2 border-b border-white/[0.05] last:border-none">
      <span className="flex items-center gap-2.5 min-w-0">
        <Icon size={16} className={c.met ? "text-emerald-400 shrink-0" : "text-zinc-600 shrink-0"} />
        <span className="text-sm text-zinc-200">{c.label}</span>
        <span className="hidden sm:inline text-[11px] uppercase tracking-wide text-zinc-500 shrink-0">
          {c.stage === "validation" ? "Newton" : "LeetCode"}
        </span>
      </span>
      <span className="text-sm text-zinc-400 text-right shrink-0">{formatValue(c)}</span>
    </li>
  );
}

function LevelCard({ level, state, pending, onSubmit, canSubmit, submitting }) {
  const border = state === "awarded" ? level.color : "rgba(255,255,255,0.08)";
  return (
    <div className="bg-[#141414] rounded-2xl border p-5 text-white" style={{ borderColor: border }}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: level.color }} />
          {level.name}
        </h2>
        {state === "awarded" && (
          <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: level.color }}>
            <Award size={16} /> Achieved
          </span>
        )}
        {state === "pending" && (
          <span className="flex items-center gap-1.5 text-sm text-amber-400"><Clock size={16} /> Waiting for review</span>
        )}
        {state === "locked" && (
          <span className="flex items-center gap-1.5 text-sm text-zinc-500"><Lock size={14} /> Finish the level before</span>
        )}
      </div>
      {level.criteria.length ? (
        <ul>{level.criteria.map((c) => <Criterion key={c.label} c={c} />)}</ul>
      ) : (
        <p className="text-sm text-zinc-400">An admin approves this level once the pod's requirements are done.</p>
      )}
      {state === "next" && (
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={onSubmit}
            disabled={!canSubmit || submitting || pending}
            className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold cursor-pointer"
          >
            {submitting ? "Sending..." : "Send for review"}
          </button>
          {!canSubmit && <span className="text-xs text-zinc-500">Available once every requirement is met.</span>}
        </div>
      )}
    </div>
  );
}

function Milestones() {
  const [data, setData] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setData((await getMyMilestones()).data);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't load milestones");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await submitMilestone();
      toast.success(res.message);
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't submit");
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) return <div className="p-8 text-zinc-400">Loading milestones...</div>;

  const pendingLevels = new Set(data.submissions.filter((s) => s.status === "pending").map((s) => s.level));
  const lastRejected = data.submissions.find((s) => s.status === "rejected" && s.level === data.nextLevel);

  return (
    <div className="max-w-4xl mx-auto w-full p-4 sm:p-6 flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3 text-white">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Milestones</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Your progress is read from your verified LeetCode account and Newton scores. An admin approves each level.
          </p>
        </div>
        <div className="flex gap-6 text-center">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-500">Achieved</p>
            <p className="text-2xl font-bold">{data.actual ? `M${data.actual}` : "-"}</p>
          </div>
          <div title="Only you and admins can see this">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Predicted</p>
            <p className="text-2xl font-bold text-orange-400">{data.predicted ? `M${data.predicted}` : "-"}</p>
          </div>
        </div>
      </header>

      {!data.leetcode.verified && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <AlertTriangle size={18} className="shrink-0" />
          <span>
            Your LeetCode account isn't verified yet, so it doesn't count.{" "}
            <Link to="/workspace/profile" className="underline">Verify it on your profile</Link>.
          </span>
        </div>
      )}
      {lastRejected?.note && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          Your last request for Milestone {lastRejected.level} was declined: {lastRejected.note}
        </div>
      )}

      {data.levels.map((level) => {
        const state = level.awarded
          ? "awarded"
          : pendingLevels.has(level.level)
            ? "pending"
            : level.level === data.nextLevel
              ? "next"
              : "locked";
        return (
          <LevelCard
            key={level.level}
            level={level}
            state={state}
            pending={pendingLevels.has(level.level)}
            canSubmit={data.canSubmit}
            submitting={submitting}
            onSubmit={onSubmit}
          />
        );
      })}
    </div>
  );
}

export default Milestones;
