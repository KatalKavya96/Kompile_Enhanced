import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Minus, TrendingDown, TrendingUp, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getMyScores } from "../../api/milestones.api.js";
import PageHeader from "../../components/PageHeader";
import Rows from "../../components/Profile/stats/Rows.jsx";
import { JUSPAY_PATH } from "../../lib/juspay";
import { milestoneColor } from "../../lib/milestoneColor";
import { changeSince, heldOn, latestScored, marksShort, percentOf, scoreGroups, scorePath, statusLabel } from "../../lib/scores";

const colorOf = (level) => (level ? milestoneColor(level) : "var(--brand)");
const shown = (percent) => (percent == null ? "NA" : `${percent}%`);
const ATTENDANCE = { present: "Present", home: "At home", absent: "Absent" };

function Entry({ event, selected }) {
  const short = marksShort(event);
  return (
    <li>
      <Link
        to={scorePath(event._id)}
        aria-current={selected ? "page" : undefined}
        className={`flex items-baseline justify-between gap-4 rounded-lg px-3 py-2.5 text-sm ${selected ? "lg:bg-brand/10" : ""} hover:bg-foreground/5`}
      >
        <span className="min-w-0">
          <span className="block break-words font-medium">{event.title}</span>
          <span className="mt-0.5 block text-xs text-subtle-foreground">{statusLabel(event) ?? heldOn(event.heldAt)}{short > 0 && ` · ${short} short`}</span>
        </span>
        <span className="shrink-0 font-semibold">{event.score ?? "NA"}/{event.maxScore}</span>
      </Link>
    </li>
  );
}

function Outcome({ event }) {
  const { passMark, highest } = event.summary;
  if (event.status !== "scored") return <p className="text-sm text-muted-foreground">{statusLabel(event)}</p>;
  if (passMark == null) return <p className="text-sm text-muted-foreground">Doesn&apos;t count towards a milestone</p>;
  const short = marksShort(event);
  const passed = short === 0;
  const Icon = passed ? CheckCircle2 : XCircle;
  return (
    <div className="text-sm">
      <p className={`flex items-center gap-1.5 font-semibold ${passed ? "text-success" : "text-destructive"}`}>
        <Icon size={16} aria-hidden="true" /> {passed ? "Passed" : `${short} short of passing`}
      </p>
      {!passed && highest >= passMark && <p className="mt-1 text-muted-foreground">You already passed with {highest}%.</p>}
    </div>
  );
}

// A drop stays in the plain text colour: the number says enough.
function Change({ change }) {
  if (!change) return null;
  const { points, from } = change;
  const words = points === 0 ? "Same as" : `${Math.abs(points)} ${Math.abs(points) === 1 ? "point" : "points"} ${points > 0 ? "up on" : "down on"}`;
  const Icon = points > 0 ? TrendingUp : points < 0 ? TrendingDown : Minus;
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
      <Icon size={16} className={`shrink-0 ${points > 0 ? "text-success" : ""}`} aria-hidden="true" />
      <span><span className={`font-semibold ${points > 0 ? "text-success" : "text-foreground"}`}>{words}</span> {from.title} ({percentOf(from)}%)</span>
    </p>
  );
}

function Detail({ event, change, level, previous, next }) {
  const percent = percentOf(event);
  const { passMark, highest, average, taken, held } = event.summary;
  const kinds = `${event.about}s`;
  return (
    <section aria-labelledby="score-title" className="panel">
      <h2 id="score-title" className="break-words text-xl font-bold">{event.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{event.about} · {heldOn(event.heldAt)}</p>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p className="text-5xl font-extrabold tracking-tight max-sm:text-4xl">
          {event.score ?? "NA"}<span className="text-xl font-normal text-muted-foreground"> / {event.maxScore}</span>
        </p>
        <Outcome event={event} />
      </div>
      <div className="relative mt-5 h-2.5 rounded-full bg-foreground/10" aria-hidden="true">
        <div className="h-full rounded-full" style={{ width: `${percent ?? 0}%`, background: colorOf(level) }} />
        {passMark != null && <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${passMark}%` }} />}
      </div>
      {passMark != null && <p className="mt-3 text-xs text-subtle-foreground">The line is the {passMark}% pass mark.</p>}
      <Change change={change} />

      <div className="mt-8 grid gap-x-12 gap-y-6 border-t border-border pt-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-3 text-xs text-subtle-foreground">This one</h3>
          <Rows
            rows={[
              { label: "Percentage", value: shown(percent) },
              ...(event.attendance ? [{ label: "Attendance", value: ATTENDANCE[event.attendance] }] : []),
            ]}
          />
        </div>
        <div>
          <h3 className="mb-3 text-xs text-subtle-foreground">All {kinds}</h3>
          <Rows
            rows={[
              { label: "Your highest", value: shown(highest) },
              { label: "Your average", value: shown(average) },
              { label: "Attended", value: `${taken} of ${held}` },
            ]}
          />
        </div>
      </div>
      {event.kind === "oa" && (
        <Link to={JUSPAY_PATH} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand">
          Practise Juspay OA problems <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}

      <nav aria-label="Other scores" className="mt-8 flex justify-between gap-6 border-t border-border pt-5 text-sm text-muted-foreground">
        {previous ? (
          <Link to={scorePath(previous._id)} className="flex min-w-0 items-center gap-2 hover:text-foreground">
            <ArrowLeft size={15} className="shrink-0" aria-hidden="true" /><span className="sr-only">Previous:</span> {previous.title}
          </Link>
        ) : <span />}
        {next && (
          <Link to={scorePath(next._id)} className="flex min-w-0 items-center gap-2 text-right hover:text-foreground">
            <span className="sr-only">Next:</span> {next.title} <ArrowRight size={15} className="shrink-0" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </section>
  );
}

// Every contest, mock and OA on the left and the picked one on the right, each
// with its own address. A phone shows the list first and then the picked one.
export default function Scores() {
  const { eventId } = useParams();
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setGroups(scoreGroups((await getMyScores()).data));
    } catch (e) {
      setError(e?.response?.data?.message || "Couldn't load your scores");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) {
    return (
      <p role="alert" className="text-foreground/85">
        {error}. <button type="button" onClick={load} className="cursor-pointer font-semibold text-brand">Try again</button>
      </p>
    );
  }
  if (!groups) return <div className="text-muted-foreground">Loading your scores...</div>;

  const events = groups.flatMap((g) => g.events);
  const event = eventId ? events.find((e) => e._id === eventId) : latestScored(events);
  const at = events.indexOf(event);
  const group = groups.find((g) => g.events.includes(event));

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Scores" text="Only you and admins can see these." />
      {!events.length ? (
        <p className="panel text-sm text-muted-foreground">No contests or mocks held yet.</p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <nav aria-label="Contests" className={`panel flex flex-col gap-6 px-4 max-sm:px-3 ${eventId ? "max-lg:hidden" : ""}`}>
            {groups.map((g) => (
              <div key={g.id}>
                <h2 className="mb-1.5 flex items-center gap-2 px-3 text-xs font-medium text-muted-foreground">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: colorOf(g.level) }} />
                  {g.title}
                </h2>
                <ul>{g.events.map((e) => <Entry key={e._id} event={e} selected={e === event} />)}</ul>
              </div>
            ))}
          </nav>
          <div className={eventId ? "" : "max-lg:hidden"}>
            <Link to="/workspace/scores" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
              <ArrowLeft size={15} aria-hidden="true" /> All scores
            </Link>
            {event ? (
              <Detail
                event={event}
                change={changeSince(event, group.events)}
                level={group.level}
                previous={events[at - 1]}
                next={events[at + 1]}
              />
            ) : (
              <p className="panel text-sm text-muted-foreground">This contest isn&apos;t on the site any more. Pick another one.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
