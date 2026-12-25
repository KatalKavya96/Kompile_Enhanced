import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import { AlertTriangle, BadgeCheck, ChevronDown, ExternalLink, RefreshCw } from "lucide-react";
import { checkLeetcodeSolves, getAssignments, setProblemProgress } from "../../api/assignments.api.js";
import PageHeader from "../../components/PageHeader";
import QuestionCompletionCheckbox from "../../components/workspace/sheetsDash/QuestionCompletionCheckbox";

const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";

const PRIORITY = {
  direct: { label: "Asked in Juspay OA", className: "bg-brand/15 text-brand" },
  variation: { label: "Juspay variation", className: "bg-accent text-foreground/85" },
  practice: { label: "Practice", className: "bg-accent text-muted-foreground" },
};
const DIFFICULTY = { easy: "text-success", medium: "text-warning", hard: "text-destructive" };

// "2026-12-25" is a calendar day in India, so it is shown as is in any time zone.
const day = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;

function ProgressBar({ done, total }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-accent" aria-hidden="true">
      <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </div>
  );
}

function Stat({ label, done, total, note }) {
  return (
    <div className="panel">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums max-sm:text-2xl">
        {done}<span className="text-lg font-semibold text-muted-foreground"> / {total}</span>
      </p>
      <div className="mt-4 flex"><ProgressBar done={done} total={total} /></div>
      <p className="mt-3 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function OutLink({ link, title, strong }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${link.label} for ${title}`}
      className={`inline-flex items-center gap-1 rounded px-1 py-1 text-xs hover:text-brand ${focusClass} ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}
    >
      {link.label}
      {strong && <ExternalLink size={12} aria-hidden="true" />}
    </a>
  );
}

function Problem({ problem, saving, onToggle }) {
  const { title, priority, difficulty, pattern, link, practice, completed, verified } = problem;
  return (
    <li className="flex items-start gap-4 border-t border-border px-6 py-4 max-sm:px-5">
      <span className="pt-0.5">
        <QuestionCompletionCheckbox title={title} completed={completed} disabled={saving || verified} onToggle={onToggle} />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className={`break-words text-sm font-medium ${completed ? "text-muted-foreground" : "text-foreground"}`}>{title}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            <span className={`rounded px-1.5 py-0.5 font-semibold ${PRIORITY[priority].className}`}>{PRIORITY[priority].label}</span>
            <span className={`font-semibold capitalize ${DIFFICULTY[difficulty]}`}>{difficulty}</span>
            <span>{pattern}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {verified && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
              <BadgeCheck size={14} aria-hidden="true" /> LeetCode confirmed
            </span>
          )}
          {completed && !verified && <span className="text-xs text-muted-foreground">Self-reported</span>}
          {practice && <OutLink link={{ ...practice, label: `Similar: ${practice.label}${practice.assignment ? ` in ${practice.assignment}` : ""}` }} title={title} />}
          <OutLink link={link} title={title} strong />
        </div>
      </div>
    </li>
  );
}

function Assignment({ assignment, open, savingKey, onToggle }) {
  const { title, tracker, date, due, optional, note, problems } = assignment;
  const done = problems.filter((p) => p.completed).length;
  return (
    <details open={open} className="group panel overflow-hidden p-0 max-sm:p-0">
      <summary className={`flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-3 rounded-xl px-6 py-5 hover:bg-foreground/[0.03] max-sm:px-5 [&::-webkit-details-marker]:hidden ${focusClass}`}>
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="text-lg font-bold leading-snug">{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {[date && day(date), `Tracker: ${tracker}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className="text-xs font-semibold text-muted-foreground">{optional ? "Optional" : `Due ${day(due)}`}</span>
        <div className="flex w-44 items-center gap-3 max-sm:w-full">
          <ProgressBar done={done} total={problems.length} />
          <span className="text-sm font-semibold tabular-nums">{done}/{problems.length}</span>
        </div>
        <ChevronDown size={16} className="shrink-0 text-muted-foreground group-open:rotate-180 max-sm:hidden" aria-hidden="true" />
      </summary>
      {note && <p className="border-t border-border px-6 py-4 text-sm text-muted-foreground max-sm:px-5">{note}</p>}
      <ul>
        {problems.map((p) => (
          <Problem key={p.key} problem={p} saving={savingKey === p.key} onToggle={() => onToggle(p)} />
        ))}
      </ul>
    </details>
  );
}

export default function Assignments() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [savingKey, setSavingKey] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await getAssignments());
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load assignments"));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async ({ key, completed }) => {
    setSavingKey(key);
    try {
      await setProblemProgress(key, !completed);
      await load();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save progress"));
    } finally {
      setSavingKey(null);
    }
  };

  const check = async () => {
    setChecking(true);
    try {
      const { confirmed } = await checkLeetcodeSolves();
      toast.success(confirmed ? `${confirmed} ${confirmed === 1 ? "problem" : "problems"} confirmed` : "Nothing new in your last 20 accepted submissions");
      if (confirmed) await load();
    } catch (e) {
      toast.error(e?.response?.status >= 500 ? "LeetCode isn't answering. Try again shortly." : errMsg(e, "Couldn't check LeetCode"));
    } finally {
      setChecking(false);
    }
  };

  if (!data) {
    return error
      ? <p role="alert" className="text-foreground/85">{error}</p>
      : <div className="text-muted-foreground">Loading assignments...</div>;
  }

  const { summary: { all, direct }, assignments, leetcodeVerified } = data;
  const latest = assignments.filter((a) => a.date).at(-1)?.slug;

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Assignments" text="Every Juspay and DSA Space problem, by session. Start with the ones asked in a Juspay OA.">
        {leetcodeVerified && (
          <button
            type="button"
            onClick={check}
            disabled={checking}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw size={15} className={checking ? "animate-spin" : ""} aria-hidden="true" />
            {checking ? "Checking..." : "Check my LeetCode"}
          </button>
        )}
      </PageHeader>

      {!leetcodeVerified && (
        <div className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 px-6 py-5 text-sm text-warning">
          <AlertTriangle size={18} className="shrink-0" />
          <span>
            Your LeetCode solves can't be confirmed yet.{" "}
            <Link to="/workspace/profile" className="underline">Verify your account on your profile</Link>.
          </span>
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Stat label="Asked in a Juspay OA" {...direct} note="Solve these first." />
        <Stat label="All problems" {...all} note={`${all.verified} confirmed by LeetCode. Optional ones aren't counted.`} />
      </div>

      <p className="text-sm text-muted-foreground">
        LeetCode problems are confirmed from your 20 most recent accepted submissions, so check after each session. Tick
        Newton portal problems yourself once the portal accepts them; they show as self-reported.
      </p>

      {assignments.map((a) => (
        <Assignment key={a.slug} assignment={a} open={a.slug === latest} savingKey={savingKey} onToggle={toggle} />
      ))}
    </div>
  );
}
