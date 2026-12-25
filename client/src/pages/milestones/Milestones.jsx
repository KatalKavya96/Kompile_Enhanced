import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import { CheckCircle2, Circle, Lock, Award, Clock, AlertTriangle } from "lucide-react";
import { getMyMilestones, submitMilestone } from "../../api/milestones.api.js";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import { milestoneColor } from "../../lib/milestoneColor";

function formatValue(c) {
  if (c.unavailable) return "Not set up yet";
  if (c.type === "event_score") return c.current == null ? "No score yet" : `Best ${c.current}% (need ${c.target}%)`;
  if (c.type === "peak_rating") return `${c.current ?? "-"} / ${c.target}`;
  return `${c.current ?? 0} / ${c.target ?? "-"}`;
}

function Criterion({ c }) {
  const Icon = c.met ? CheckCircle2 : Circle;
  return (
    <li className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-none">
      <span className="flex items-center gap-2.5 min-w-0">
        <Icon size={16} className={c.met ? "text-success shrink-0" : "text-subtle-foreground shrink-0"} />
        <span className="text-sm text-foreground">{c.label}</span>
        <span className="hidden sm:inline text-[11px] uppercase tracking-wide text-subtle-foreground shrink-0">
          {c.stage === "validation" ? "Newton" : "LeetCode"}
        </span>
      </span>
      <span className="text-sm text-muted-foreground text-right shrink-0">{formatValue(c)}</span>
    </li>
  );
}

function LevelCard({ level, state, pending, onSubmit, canSubmit, submitting }) {
  const border = state === "awarded" ? milestoneColor(level.level) : "var(--border)";
  return (
    <div className="bg-card rounded-2xl border p-5 text-foreground" style={{ borderColor: border }}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold flex items-center gap-3">
          <MilestoneBadge level={level.level} label={level.name} size={72} className="max-sm:size-12" locked={state !== "awarded"} />
          {level.name}
        </h2>
        {state === "awarded" && (
          <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: milestoneColor(level.level) }}>
            <Award size={16} /> Achieved
          </span>
        )}
        {state === "pending" && (
          <span className="flex items-center gap-1.5 text-sm text-warning"><Clock size={16} /> Waiting for review</span>
        )}
        {state === "locked" && (
          <span className="flex items-center gap-1.5 text-sm text-subtle-foreground"><Lock size={14} /> Finish the level before</span>
        )}
      </div>
      {level.criteria.length ? (
        <ul>{level.criteria.map((c) => <Criterion key={c.label} c={c} />)}</ul>
      ) : (
        <p className="text-sm text-muted-foreground">An admin approves this level once the pod's requirements are done.</p>
      )}
      {state === "next" && (
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={onSubmit}
            disabled={!canSubmit || submitting || pending}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold cursor-pointer"
          >
            {submitting ? "Sending..." : "Send for review"}
          </button>
          {!canSubmit && <span className="text-xs text-subtle-foreground">Available once every requirement is met.</span>}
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

  if (!data) return <div className="p-8 text-muted-foreground">Loading milestones...</div>;

  const pendingLevels = new Set(data.submissions.filter((s) => s.status === "pending").map((s) => s.level));
  const lastRejected = data.submissions.find((s) => s.status === "rejected" && s.level === data.nextLevel);

  return (
    <div className="max-w-4xl mx-auto w-full p-4 sm:p-6 flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3 text-foreground">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Milestones</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Your progress is read from your verified LeetCode account and Newton scores. An admin approves each level.
          </p>
        </div>
        <div className="flex gap-6 text-center">
          <div>
            <p className="text-xs uppercase tracking-wide text-subtle-foreground">Achieved</p>
            <p className="flex items-center justify-center gap-1 text-2xl font-bold">
              {data.actual > 0 && <MilestoneBadge level={data.actual} size={32} />}
              {data.actual ? `M${data.actual}` : "-"}
            </p>
          </div>
          <div title="Only you and admins can see this">
            <p className="text-xs uppercase tracking-wide text-subtle-foreground">Predicted</p>
            <p className="text-2xl font-bold text-brand">{data.predicted ? `M${data.predicted}` : "-"}</p>
          </div>
        </div>
      </header>

      {!data.leetcode.verified && (
        <div className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <AlertTriangle size={18} className="shrink-0" />
          <span>
            Your LeetCode account isn't verified yet, so it doesn't count.{" "}
            <Link to="/workspace/profile" className="underline">Verify it on your profile</Link>.
          </span>
        </div>
      )}
      {lastRejected?.note && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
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
