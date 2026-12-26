import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { createEvent, deleteEvent, listEvents, updateEvent } from "../../api/admin.api.js";
import EventCard from "../../components/home/EventCard";
import { contestLine, contestName, contestTitle, dayOf, daysLeft, daysUntil, heldAtFrom, startOf } from "../../lib/contests";
import { indiaDay } from "../../lib/indiaTime";
import { card, danger, errMsg, ghost, input, primary } from "./ui.js";
import Empty from "./Empty.jsx";

const longDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Every contest and mock that a milestone asks for, with its planned dates,
// soonest first.
function plan({ levels, events }) {
  return levels.flatMap(({ level, criteria }) =>
    criteria.filter((c) => c.type === "event_score").map(({ eventKind: kind, label, minPercent }) => {
      const held = events.filter((e) => e.level === level && e.kind === kind); // newest first
      const name = contestName({ label, level, kind });
      return {
        id: `${level}:${kind}`, level, kind, name, passMark: minPercent,
        maxScore: held[0]?.maxScore ?? 100,
        dates: held.filter((e) => e.heldAt && daysUntil(e.heldAt) >= 0).reverse().map((event) => ({ ...event, name })),
      };
    }));
}

function AddDay({ contests, onSaved }) {
  const [day, setDay] = useState("");
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);
  const isThere = (contest) => contest.dates.some((e) => dayOf(e) === day);
  const adding = contests.filter((c) => picked.includes(c.id) && !isThere(c));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      for (const { level, kind, name, maxScore } of adding) {
        await createEvent({ level, kind, title: contestTitle(name, day), heldAt: day, maxScore });
      }
      toast.success("Students can see the date now");
      setDay("");
      setPicked([]);
    } catch (err) {
      toast.error(errMsg(err, "Couldn't add every contest"));
    }
    await onSaved(); // also after a failure, to show the ones that were added
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className={card}>
      <h3 className="font-semibold">Add a contest day</h3>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
        <input aria-label="Contest day" type="date" required min={indiaDay(new Date())} value={day} onChange={(e) => setDay(e.target.value)} className={input} />
        <fieldset className="flex flex-wrap gap-x-6 gap-y-3">
          <legend className="sr-only">Held that day</legend>
          {contests.map((contest) => (
            <label key={contest.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={isThere(contest)}
                checked={isThere(contest) || picked.includes(contest.id)}
                onChange={(e) => setPicked((ids) => (e.target.checked ? [...ids, contest.id] : ids.filter((id) => id !== contest.id)))}
              />
              {contest.name}
            </label>
          ))}
        </fieldset>
        <button disabled={saving || !day || !adding.length} className={primary}>{saving ? "Adding..." : "Add"}</button>
      </div>
    </form>
  );
}

function PlannedContest({ event, onSaved }) {
  const saved = startOf(event);
  const [time, setTime] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hasScores = event.scoreCount + event.heldCount > 0;

  const run = async (work, done) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      await onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't save the change"));
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
      <span className="min-w-32 flex-1 text-sm font-medium">{event.name}</span>
      {confirming ? (
        <>
          <span className="text-sm text-muted-foreground">Students won&apos;t see it any more.</span>
          <button type="button" disabled={busy} onClick={() => run(() => deleteEvent(event._id), "Date taken off")} className={danger}>Take it off</button>
          <button type="button" onClick={() => setConfirming(false)} className={ghost}>Keep it</button>
        </>
      ) : (
        <>
          <input aria-label={`Start time of the ${event.name}`} title="Leave empty until it is known" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
          {time !== saved && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => updateEvent(event._id, { title: event.title, heldAt: heldAtFrom(dayOf(event), time) }), "Start time saved")}
              className={primary}
            >
              Save
            </button>
          )}
          {!hasScores && <button type="button" onClick={() => setConfirming(true)} className={danger}>Take off</button>}
        </>
      )}
    </li>
  );
}

// The dates on the blue card on students' home pages. One day can hold several
// contests. Each is an ordinary event, so its marks are uploaded under Newton
// scores afterwards.
export default function ContestDates() {
  const [contests, setContests] = useState(null);
  const load = useCallback(
    () => listEvents().then((data) => setContests(plan(data))).catch((err) => toast.error(errMsg(err, "Couldn't load the contests"))),
    [],
  );
  useEffect(() => { load(); }, [load]);

  if (!contests) return <Empty>Loading...</Empty>;
  const planned = contests.flatMap((c) => c.dates);
  const days = [...new Set(planned.map(dayOf))].sort();
  return (
    <div className="flex flex-col gap-6">
      <AddDay contests={contests} onSaved={load} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={card}>
          <h3 className="font-semibold">Planned</h3>
          <p className="mt-1 text-xs text-subtle-foreground">Start times are in India time and can be added later.</p>
          {!days.length && <p className="mt-4 text-sm text-muted-foreground">No contest days yet.</p>}
          {days.map((day) => (
            <div key={day} className="mt-6">
              <h4 className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold">
                {longDay(day)}
                <span className="font-normal text-muted-foreground">{daysLeft(`${day}T00:00:00+05:30`)}</span>
              </h4>
              <ul className="mt-2 divide-y divide-border border-t border-border">
                {planned.filter((e) => dayOf(e) === day).map((e) => <PlannedContest key={`${e._id}:${e.heldAt}:${e.hasStartTime}`} event={e} onSaved={load} />)}
              </ul>
            </div>
          ))}
        </section>

        <section>
          <h3 className="font-semibold">What students see on Home</h3>
          <p className="mb-4 mt-1 text-xs text-subtle-foreground">Each student sees only the next one they still have to pass.</p>
          <div className="flex flex-col gap-3">
            {contests.map(({ id, name, passMark, dates: [next] }) => (
              <EventCard key={id} event={{ tone: "newton", title: next ? name : `Next ${name}`, detail: contestLine({ ...next, passMark }), heldAt: next?.heldAt }} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
