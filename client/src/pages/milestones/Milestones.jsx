import { useContext, useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { Clock, Lock } from "lucide-react";
import { getMyMilestones, submitMilestone } from "../../api/milestones.api.js";
import LeetcodeVerifyCard from "../../components/Profile/LeetcodeVerifyCard";
import EventList from "../../components/milestones/EventList";
import MilestonePath from "../../components/milestones/MilestonePath";
import { Task } from "../../components/home/Standing";
import { UserContext } from "../../context/UserContext";
import { headline } from "../../lib/home";
import { needsVerification } from "../../lib/verification";
import { setNextMilestone } from "../../lib/nextMilestone";

const taken = (e) => e.status === "scored";

// What one milestone needs and where the student stands on it.
function LevelPanel({ level, events, unverified, canSubmit, submitting, onSubmit }) {
  const { state, name, criteria } = level;
  const met = criteria.filter((c) => c.met).length;
  return (
    <section aria-labelledby="level-title" className="panel">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="level-title" className="text-xl font-bold">{name}</h2>
        <p className="text-sm text-muted-foreground">
          {state === "awarded" ? <span className="font-semibold text-success">Achieved</span> : criteria.length > 0 && `${met} of ${criteria.length} done`}
        </p>
      </div>
      <div className={`mt-4 grid gap-x-14 gap-y-6 ${events.length ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : ""}`}>
        <div>
          {criteria.length ? (
            <ul className="-my-1">{criteria.map((c) => <Task key={c.label} task={c} unverified={unverified} />)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">An admin approves this level once the pod&apos;s requirements are done.</p>
          )}
        </div>
        {events.length > 0 && (
          <div className="border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-2.5">
            <h3 className="mb-3 text-sm text-muted-foreground">{events.some(taken) ? "Your attempts" : "Held so far"}</h3>
            <EventList events={events} linked />
          </div>
        )}
      </div>
      {state === "pending" && (
        <p className="mt-5 flex items-center gap-2 border-t border-border pt-5 text-sm text-warning">
          <Clock size={16} aria-hidden="true" /> Waiting for an admin to review it
        </p>
      )}
      {state === "locked" && (
        <p className="mt-5 flex items-center gap-2 border-t border-border pt-5 text-sm text-muted-foreground">
          <Lock size={14} aria-hidden="true" /> Opens after Milestone {level.level - 1}. What you do now already counts.
        </p>
      )}
      {state === "next" && canSubmit && (
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-border pt-5">
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            className="cursor-pointer rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? "Sending..." : "Send for review"}
          </button>
          <p className="text-sm text-muted-foreground">An admin checks it, then the badge is yours.</p>
        </div>
      )}
    </section>
  );
}

function Milestones() {
  const { user } = useContext(UserContext);
  const userId = user.id;
  const [data, setData] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [picked, setPicked] = useState(null);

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

  const stateOf = ({ level, awarded }) => {
    if (awarded) return "awarded";
    if (pendingLevels.has(level)) return "pending";
    return level === data.nextLevel ? "next" : "locked";
  };
  const levels = data.levels.map((level) => ({ ...level, state: stateOf(level) }));
  // Opens on the one being worked towards, or the last once all are done.
  const shown = levels.find((l) => l.level === picked) ?? levels.find((l) => l.state !== "awarded") ?? levels.at(-1);
  const unverified = needsVerification(user);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-balance text-xl font-bold">
          {headline({ progress: data.progress, canSubmit: data.canSubmit, waitingForReview: pendingLevels.has(data.nextLevel) }, unverified)}
        </p>
        {data.nextLevel && data.predicted > data.nextLevel && (
          <p className="mt-1 text-sm text-muted-foreground">
            Your numbers already fit Milestone {data.predicted}. Only you and admins can see this.
          </p>
        )}
      </div>
      <MilestonePath levels={levels} picked={shown.level} onPick={setPicked} />

      {!data.leetcode.verified && data.leetcode.handle && (
        <LeetcodeVerifyCard handle={data.leetcode.handle} />
      )}
      {lastRejected?.note && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-6 py-5 text-sm text-destructive">
          Your last request for Milestone {lastRejected.level} was declined: {lastRejected.note}
        </div>
      )}

      <LevelPanel
        key={shown.level}
        level={shown}
        events={data.events.filter((e) => e.level === shown.level)}
        unverified={unverified}
        canSubmit={data.canSubmit}
        submitting={submitting}
        onSubmit={onSubmit}
      />
    </div>
  );
}

export default Milestones;
