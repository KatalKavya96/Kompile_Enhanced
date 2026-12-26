import { useContext, useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { CheckCircle2, Circle, Lock, Award, Clock } from "lucide-react";
import { getMyMilestones, submitMilestone } from "../../api/milestones.api.js";
import LeetcodeVerifyCard from "../../components/Profile/LeetcodeVerifyCard";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import EventList from "../../components/milestones/EventList";
import EventResult from "../../components/milestones/EventResult";
import { UserContext } from "../../context/UserContext";
import { milestoneColor } from "../../lib/milestoneColor";
import { formatTask, setNextMilestone } from "../../lib/nextMilestone";

function Criterion({ c }) {
  const Icon = c.met ? CheckCircle2 : Circle;
  return (
    <li className={`flex items-center justify-between gap-x-4 gap-y-1 py-2.5 ${c.type === "event_score" ? "flex-wrap" : ""}`}>
      <span className="flex items-center gap-2.5 min-w-0">
        <Icon size={16} className={c.met ? "text-success shrink-0" : "text-subtle-foreground shrink-0"} />
        <span className="text-sm text-foreground">{c.label}</span>
      </span>
      <span className="text-sm text-muted-foreground">
        {c.type === "event_score" ? <EventResult passMark={c.target} highest={c.current} average={c.average} /> : formatTask(c)}
      </span>
    </li>
  );
}

function LevelCard({ level, events, state, pending, onSubmit, canSubmit, submitting }) {
  const border = state === "awarded" ? milestoneColor(level.level) : undefined;
  return (
    <div className="panel" style={{ borderColor: border }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold flex items-center gap-3">
          <MilestoneBadge level={level.level} label={level.name} size={56} className="max-sm:size-12" locked={state !== "awarded"} />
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
      {events.length > 0 && (
        <div className="mt-3 rounded-lg bg-foreground/5 px-4 py-3">
          <EventList events={events} linked />
        </div>
      )}
      {state === "next" && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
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
  const { user } = useContext(UserContext);
  const userId = user.id;
  const [data, setData] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: mine } = await getMyMilestones();
      setData(mine);
      setNextMilestone(userId, mine.progress);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't load milestones");
    }
  }, [userId]);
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

  if (!data) return <div className="text-muted-foreground">Loading milestones...</div>;

  const pendingLevels = new Set(data.submissions.filter((s) => s.status === "pending").map((s) => s.level));
  const lastRejected = data.submissions.find((s) => s.status === "rejected" && s.level === data.nextLevel);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="text-sm text-muted-foreground">An admin approves each level once you meet it.</p>
        <dl className="flex gap-8 text-sm">
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Achieved</dt>
            <dd className="flex items-center gap-1 text-lg font-bold">
              {data.actual > 0 && <MilestoneBadge level={data.actual} size={28} />}
              {data.actual ? `M${data.actual}` : "-"}
            </dd>
          </div>
          <div className="flex items-center gap-2" title="Only you and admins can see this">
            <dt className="text-muted-foreground">Predicted</dt>
            <dd className="text-lg font-bold text-brand">{data.predicted ? `M${data.predicted}` : "-"}</dd>
          </div>
        </dl>
      </div>

      {!data.leetcode.verified && data.leetcode.handle && (
        <LeetcodeVerifyCard handle={data.leetcode.handle} />
      )}
      {lastRejected?.note && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-6 py-5 text-sm text-destructive">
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
            events={data.events.filter((e) => e.level === level.level)}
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
