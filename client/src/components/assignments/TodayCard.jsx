import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, RefreshCw } from "lucide-react";
import { toast } from "react-hot-toast";
import { checkLeetcodeSolves, getToday, setProblemProgress, setProblemRevision } from "../../api/assignments.api";
import { DIFFICULTY, PRIORITY } from "../../lib/assignments";
import QuestionCompletionCheckbox from "../workspace/sheetsDash/QuestionCompletionCheckbox";
import OutLink from "./OutLink";

const days = (n) => (n === 1 ? "1 day" : `${n} days`);

function Row({ problem, saving, onToggle }) {
  const { title, kind, priority, difficulty, revision, link, done, verified } = problem;
  const why = kind === "revise"
    ? `Revision ${revision.number} of ${revision.of}, last solved ${days(revision.daysAgo)} ago`
    : PRIORITY[priority].label;
  return (
    <li className="flex items-start gap-4 border-t border-border py-[18px]">
      <span className="pt-0.5">
        <QuestionCompletionCheckbox title={title} completed={done} disabled={saving || verified} onToggle={onToggle} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`break-words text-sm font-medium ${done ? "text-muted-foreground" : "text-foreground"}`}>{title}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          <span className={`mr-3 capitalize ${DIFFICULTY[difficulty]}`}>{difficulty}</span>
          {why}
        </p>
        {verified && (
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-success">
            <BadgeCheck size={14} aria-hidden="true" /> LeetCode confirmed
          </p>
        )}
      </div>
      <span className="shrink-0"><OutLink link={link} title={title} strong /></span>
    </li>
  );
}

// Three problems picked for this student today: new ones, and solved ones that are
// due for revision. onChange tells the page that a problem was solved or unticked.
export default function TodayCard({ onChange }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [savingKey, setSavingKey] = useState(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getToday());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const refresh = async () => {
    await load();
    onChange?.();
  };

  const toggle = async ({ key, kind, done }) => {
    setSavingKey(key);
    try {
      await (kind === "revise" ? setProblemRevision(key, !done) : setProblemProgress(key, !done));
      await refresh();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't save progress");
    } finally {
      setSavingKey(null);
    }
  };

  const check = async () => {
    setChecking(true);
    try {
      const { confirmed } = await checkLeetcodeSolves();
      toast.success(confirmed ? `${confirmed} ${confirmed === 1 ? "problem" : "problems"} confirmed` : "Nothing new in your last 20 accepted submissions");
      if (confirmed) await refresh();
    } catch (e) {
      toast.error(e?.response?.status >= 500 ? "LeetCode isn't answering. Try again shortly." : e?.response?.data?.message || "Couldn't check LeetCode");
    } finally {
      setChecking(false);
    }
  };

  // The rest of the home page still works without this section.
  if (failed && !data) return null;
  if (!data) return <div role="status" aria-label="Loading today's problems" className="panel h-72 animate-pulse" />;

  const { problems, leetcodeVerified } = data;
  const done = problems.filter((p) => p.done).length;
  const canCheck = leetcodeVerified && problems.some((p) => p.platform === "leetcode" && !p.done);

  return (
    <section className="panel pb-3 text-foreground max-sm:pb-2">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-lg font-bold leading-snug">Do this today</h2>
          {problems.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              {done === problems.length ? "All done. New ones come at midnight." : `${done} of ${problems.length} done`}
            </p>
          )}
        </div>
        {canCheck && (
          <button
            type="button"
            onClick={check}
            disabled={checking}
            className="inline-flex cursor-pointer items-center gap-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw size={14} className={checking ? "animate-spin" : ""} aria-hidden="true" />
            {checking ? "Checking..." : "Check my LeetCode"}
          </button>
        )}
      </div>
      {problems.length > 0 ? (
        <ul>
          {problems.map((p) => <Row key={p.key} problem={p} saving={savingKey === p.key} onToggle={() => toggle(p)} />)}
        </ul>
      ) : (
        <p className="border-t border-border py-4 text-sm text-muted-foreground">
          You've solved every assignment problem. Each one comes back here when it's time to revise it.
        </p>
      )}
    </section>
  );
}
