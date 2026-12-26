import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { AlertTriangle, ArrowRight, BadgeCheck, Check, CheckCircle2, ChevronDown, ExternalLink, RefreshCw } from "lucide-react";
import { checkLeetcodeSolves, getAssignments, setProblemProgress } from "../../api/assignments.api.js";
import { DIFFICULTY, PRIORITY, countProblems, inSection, nextProblem, tally } from "../../lib/assignments";
import OutLink from "../../components/assignments/OutLink";
import Countdown from "../../components/Countdown";
import { DRIVE_LABEL, JUSPAY_PATH, OA_STARTS, driveIsOver } from "../../lib/juspay";
import EventList from "../../components/milestones/EventList";
import { getMyScores } from "../../api/milestones.api.js";
import PageHeader from "../../components/PageHeader";
import Tabs from "../../components/Tabs";
import QuestionCompletionCheckbox from "../../components/workspace/sheetsDash/QuestionCompletionCheckbox";

const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";

// "2026-12-25" is a calendar day in India, so it is shown as is in any time zone.
const day = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;

// The one problem to solve now, and how far along the whole page is.
function NextUp({ next, done, total, saving, onToggle, checkButton }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <section aria-labelledby="next-up" className="panel">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-semibold">{done} of {total} solved</span>
        <span className="text-muted-foreground">{percent}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
        <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
      </div>
      {next ? (
        <>
          <p className="mt-8 text-sm text-muted-foreground max-sm:mt-6">Solve this next, from {next.from}</p>
          <h2 id="next-up" className="mt-1.5 break-words text-2xl font-extrabold tracking-tight max-sm:text-xl">{next.title}</h2>
          <ProblemFacts problem={next} className="mt-2.5 text-sm" />
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={next.link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover ${focusClass}`}
            >
              Solve on {next.platform === "leetcode" ? "LeetCode" : "Newton"} <ExternalLink size={15} aria-hidden="true" />
            </a>
            {next.platform === "leetcode" && checkButton ? checkButton : (
              <button type="button" disabled={saving} onClick={() => onToggle(next)} className={quietButton}>
                <Check size={15} aria-hidden="true" /> I solved it
              </button>
            )}
          </div>
        </>
      ) : (
        <h2 id="next-up" className="mt-6 text-xl font-bold">All solved. Go through the hard ones once more.</h2>
      )}
    </section>
  );
}

function ProblemFacts({ problem: { priority, difficulty, pattern }, className = "" }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground ${className}`}>
      <span className={`capitalize ${DIFFICULTY[difficulty]}`}>{difficulty}</span>
      <span>{pattern}</span>
      {priority !== "practice" && <span className={`font-medium ${PRIORITY[priority].className}`}>{PRIORITY[priority].label}</span>}
    </p>
  );
}

function Problem({ problem, saving, onToggle }) {
  const { title, link, practice, completed, verified } = problem;
  return (
    <li className="flex items-start gap-4 border-t border-border px-7 py-4 max-sm:px-5">
      <span className="pt-0.5">
        <QuestionCompletionCheckbox title={title} completed={completed} disabled={saving || verified} onToggle={onToggle} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`break-words text-sm font-medium ${completed ? "text-muted-foreground" : "text-foreground"}`}>{title}</p>
        <ProblemFacts problem={problem} className="mt-1.5 text-xs" />
        {verified && (
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-success">
            <BadgeCheck size={14} aria-hidden="true" /> LeetCode confirmed
          </p>
        )}
        {completed && !verified && <p className="mt-1.5 text-xs text-muted-foreground">Self-reported</p>}
        {practice && !completed && (
          <p className="-ml-1 mt-0.5">
            <OutLink link={{ ...practice, label: `Similar: ${practice.label}${practice.assignment ? ` in ${practice.assignment}` : ""}` }} title={title} />
          </p>
        )}
      </div>
      <span className="shrink-0"><OutLink link={link} title={title} strong /></span>
    </li>
  );
}

// One session or set. They share a panel, so a long list reads as one list.
function Assignment({ assignment, open, savingKey, onToggle }) {
  const { title, date, due, optional, note, problems } = assignment;
  const done = problems.filter((p) => p.completed).length;
  const finished = done === problems.length;
  // Ticking a problem can move "solve this next" to another set. The list being
  // read must not close because of it, so only the first value counts.
  const [startsOpen] = useState(open);
  return (
    <details open={startsOpen} className="group border-b border-border last:border-b-0">
      <summary className={`flex cursor-pointer list-none items-center gap-4 px-7 py-[18px] hover:bg-foreground/[0.03] max-sm:px-5 [&::-webkit-details-marker]:hidden ${focusClass}`}>
        <ProgressDot done={done} total={problems.length} />
        <div className="min-w-0 flex-1">
          <h2 className={`text-sm font-semibold leading-snug ${finished ? "text-muted-foreground" : ""}`}>{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {[date && `Held ${day(date)}`, finished ? "Done" : optional ? "Optional" : `Due ${day(due)}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className="text-sm font-semibold">{done}<span className="font-normal text-muted-foreground"> / {problems.length}</span></span>
        <ChevronDown size={16} className="shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
      </summary>
      {note && <p className="border-t border-border px-7 py-4 text-sm text-muted-foreground max-sm:px-5">{note}</p>}
      <ul>
        {problems.map((p) => (
          <Problem key={p.key} problem={p} saving={savingKey === p.key} onToggle={() => onToggle(p)} />
        ))}
      </ul>
    </details>
  );
}

// A small ring that fills up, and turns into a tick when everything is solved.
function ProgressDot({ done, total }) {
  if (done === total) {
    return <CheckCircle2 size={24} className="shrink-0 text-success" aria-hidden="true" />;
  }
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0 -rotate-90" fill="none" strokeWidth="3" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" className="stroke-foreground/15" />
      {done > 0 && <circle cx="12" cy="12" r="9.5" pathLength="100" strokeDasharray={`${(done / total) * 100} 100`} strokeLinecap="round" className="stroke-brand" />}
    </svg>
  );
}

// Your marks and attendance in the mock OAs. The problems below still work
// without them, so a failure stays quiet.
function MyMockOas() {
  const [oa, setOa] = useState(null);
  useEffect(() => {
    let active = true;
    getMyScores().then(({ data }) => { if (active) setOa(data.oa); }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!oa?.held) return null;
  return (
    <section aria-labelledby="mock-oas" className="panel h-fit">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="mock-oas" className="font-bold">Your mock OAs</h2>
        <Link to="/workspace/scores" className="text-sm font-semibold text-brand">All scores</Link>
      </div>
      <EventList events={oa.events} linked />
      {oa.highest != null && (
        <p className="mt-5 flex items-baseline justify-between border-t border-border pt-4 text-sm text-muted-foreground">
          Your best <b className="text-lg text-foreground">{oa.highest}%</b>
        </p>
      )}
    </section>
  );
}

const quietButton = `inline-flex cursor-pointer items-center gap-2 rounded-lg bg-foreground/10 px-4 py-2.5 text-sm font-semibold hover:bg-foreground/15 disabled:cursor-wait disabled:opacity-60 ${focusClass}`;

// The Assignments tab in Practice, with a tab for each type, and the Juspay OA
// page, which is `section="juspay-oa"`. Each problem is listed in one place only.
export default function Assignments({ section }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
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

  const { leetcodeVerified, types } = data;
  const isJuspay = section === "juspay-oa";
  const type = section ?? (types.find((t) => t.id === params.get("type")) ?? types[0]).id;
  const assignments = inSection(data.assignments, type);
  const { done, total } = countProblems(assignments);
  const next = nextProblem(assignments);
  const elsewhere = tally(data.assignments.filter((a) => a.section !== "juspay-oa"), (p) => p.priority === "direct");
  // Types with nothing in them yet stay out of the way until they have something.
  const shownTypes = types.filter((t) => t.id === type || inSection(data.assignments, t.id).length);

  const checkButton = leetcodeVerified && (
    <button
      type="button"
      onClick={check}
      disabled={checking}
      className={quietButton}
    >
      <RefreshCw size={15} className={checking ? "animate-spin" : ""} aria-hidden="true" />
      {checking ? "Checking..." : "Check my LeetCode"}
    </button>
  );

  return (
    <div className="flex flex-col gap-6 text-foreground">
      {isJuspay ? (
        <PageHeader title="Juspay OA" text={`Juspay drive: ${DRIVE_LABEL}.`}>
          {!driveIsOver() && <Countdown to={OA_STARTS} name="the Juspay OA" />}
        </PageHeader>
      ) : (
        <Tabs
          look="pill"
          label="Assignment types"
          tabs={shownTypes}
          value={type}
          onChange={(id) => (id === "juspay-oa" ? navigate(JUSPAY_PATH) : setParams({ type: id }))}
        />
      )}

      {!leetcodeVerified && (
        <div className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 px-6 py-5 text-sm text-warning">
          <AlertTriangle size={18} className="shrink-0" />
          <span>
            Your LeetCode solves can't be confirmed yet.{" "}
            <Link to="/workspace/profile" className="underline">Verify your account on your profile</Link>.
          </span>
        </div>
      )}

      {!assignments.length ? <p className="panel text-sm text-muted-foreground">Coming soon.</p> : (
        <div className={`grid items-start gap-6 ${isJuspay ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]" : ""}`}>
          <div className="flex min-w-0 flex-col gap-6">
            <NextUp next={next} done={done} total={total} saving={savingKey === next?.key} onToggle={toggle} checkButton={checkButton} />
            <div className="panel overflow-hidden p-0 max-sm:p-0">
              {assignments.map((a) => (
                <Assignment key={a.slug} assignment={a} open={a.slug === (next?.set ?? assignments[0].slug)} savingKey={savingKey} onToggle={toggle} />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 text-sm text-muted-foreground">
              <p className="max-w-xl">
                LeetCode problems are ticked for you from your last 20 accepted submissions. Tick Newton portal problems yourself.
              </p>
              {next?.platform !== "leetcode" && checkButton}
            </div>
          </div>
          {isJuspay && (
            <div className="flex min-w-0 flex-col gap-6">
              <MyMockOas />
              {elsewhere.done < elsewhere.total && (
                <Link to="/workspace/assignments" className="panel group block">
                  <h2 className="font-bold group-hover:text-brand">{elsewhere.total - elsewhere.done} more asked in a Juspay OA</h2>
                  <p className="mt-1.5 flex items-center justify-between gap-4 text-sm text-muted-foreground">
                    They are in your DSA Space assignments. <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
                  </p>
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
