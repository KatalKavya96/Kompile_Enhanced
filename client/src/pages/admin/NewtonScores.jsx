import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { Upload } from "lucide-react";
import { listEvents, createEvent, updateEvent, deleteEvent, listEventResults, recordScores, setPassMark } from "../../api/admin.api.js";
import { hasEnrollment, parseCsv, toScoreRows } from "../../lib/csv.js";
import { card, input, primary, danger, ghost, errMsg } from "./ui.js";
import { dayOf, heldAtFrom, startOf } from "../../lib/contests";
import { inBatches, PLACES } from "../../lib/scores";
import Empty from "./Empty.jsx";
import SheetSync from "./SheetSync.jsx";
import EventResult from "../../components/milestones/EventResult";

function NewEventForm({ levels, onCreated }) {
  const [form, setForm] = useState({ level: "1", kind: "contest", title: "", day: "", time: "", maxScore: "100" });
  const [saving, setSaving] = useState(false);
  const isOa = form.level === "oa";
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { day, time, ...details } = form;
      await createEvent({ ...details, heldAt: heldAtFrom(day, time), level: isOa ? null : Number(form.level), kind: isOa ? "oa" : form.kind, maxScore: Number(form.maxScore) });
      toast.success("Event created");
      setForm((f) => ({ ...f, title: "", day: "", time: "" }));
      onCreated();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't create event"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className={`${card} grid gap-5 sm:grid-cols-7`}>
      <h3 className="sm:col-span-7 font-semibold">New contest or mock</h3>
      <select name="level" aria-label="What it is for" value={form.level} onChange={set} className={`${input} ${isOa ? "sm:col-span-2" : ""}`}>
        {levels.map((l) => <option key={l.level} value={l.level}>{l.name}</option>)}
        <option value="oa">Juspay mock OA, no milestone</option>
      </select>
      {!isOa && (
        <select name="kind" aria-label="Contest or mock" value={form.kind} onChange={set} className={input}>
          <option value="contest">Contest</option>
          <option value="mock">Mock</option>
        </select>
      )}
      <input name="title" required maxLength={120} placeholder={isOa ? "Title, e.g. Mock OA 1" : "Title, e.g. M1 contest (retest)"} value={form.title} onChange={set} className={`${input} sm:col-span-2`} />
      <input name="day" type="date" aria-label="Date" title="Date, or empty until it is confirmed" value={form.day} onChange={set} className={input} />
      <input name="time" type="time" aria-label="Start time" title="Start time, or empty until it is known" value={form.time} onChange={set} className={input} />
      <input name="maxScore" type="number" min="1" required value={form.maxScore} onChange={set} className={input} title="Maximum score" />
      <button disabled={saving} className={`${primary} sm:col-span-7 justify-self-start`}>{saving ? "Creating..." : "Create event"}</button>
    </form>
  );
}

function PassMark({ level, criterion, onSaved }) {
  const [value, setValue] = useState(String(criterion.minPercent));
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setPassMark(level, { kind: criterion.eventKind, minPercent: Number(value) });
      toast.success("Pass mark updated");
      await onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't update the pass mark"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 text-sm">
      <label className="flex flex-1 items-center justify-between gap-3">
        {criterion.label}
        <span className="flex items-center gap-1">
          <input type="number" min="1" max="100" step="any" required value={value} onChange={(e) => setValue(e.target.value)} className={`${input} w-20`} /> %
        </span>
      </label>
      <button disabled={saving || Number(value) === criterion.minPercent} className={ghost}>Save</button>
    </form>
  );
}

function PassMarks({ levels, onSaved }) {
  return (
    <div className={card}>
      <h3 className="font-semibold">Pass marks</h3>
      <p className="mt-1 text-xs text-subtle-foreground">A change applies at once, including to requests waiting for review. Milestones already awarded stay.</p>
      <div className="mt-4 grid gap-x-10 gap-y-3 md:grid-cols-2">
        {levels.flatMap((l) => l.criteria.filter((c) => c.type === "event_score").map((c) => (
          <PassMark key={`${l.level}:${c.eventKind}`} level={l.level} criterion={c} onSaved={onSaved} />
        )))}
      </div>
    </div>
  );
}

function EditEvent({ event, onSaved }) {
  const [title, setTitle] = useState(event.title);
  const [day, setDay] = useState(dayOf(event));
  const [time, setTime] = useState(startOf(event));
  const [resultsFinal, setResultsFinal] = useState(Boolean(event.resultsFinal));
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateEvent(event._id, { title, heldAt: heldAtFrom(day, time), resultsFinal });
      toast.success("Event updated");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't update event"));
      setSaving(false);
    }
  };
  const remove = async () => {
    setSaving(true);
    try {
      await deleteEvent(event._id);
      toast.success("Event deleted");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't delete event"));
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap gap-3">
      <input aria-label="Title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={`${input} flex-1 min-w-48`} />
      <input aria-label="Date" type="date" title="Leave empty until it is confirmed" value={day} onChange={(e) => setDay(e.target.value)} className={input} />
      <input aria-label="Start time" type="time" title="Leave empty until it is known" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={resultsFinal} onChange={(e) => setResultsFinal(e.target.checked)} /> All results are in
      </label>
      <button disabled={saving} className={primary}>Save</button>
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className={danger}>Delete</button>
      ) : (
        <div className="flex w-full flex-wrap items-center gap-3 text-sm">
          <span>Delete this event and its {event.scoreCount + event.heldCount} scores? Milestones already awarded stay.</span>
          <button type="button" disabled={saving} onClick={remove} className={danger}>Delete event</button>
          <button type="button" onClick={() => setConfirming(false)} className={ghost}>Keep it</button>
        </div>
      )}
    </form>
  );
}

function UploadScores({ event, onDone }) {
  const [parsed, setParsed] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) return toast.error("Keep the file under 1 MB");
    const { headers, rows } = parseCsv(await file.text());
    if (!headers.includes("score") && !headers.includes("marks")) return toast.error("The CSV needs a 'score' column");
    if (!headers.includes("email") && !headers.includes("username") && !hasEnrollment(headers)) return toast.error("The CSV needs an 'email', 'username' or 'enrollment no' column");
    setParsed(toScoreRows(rows));
    setResult(null);
  };

  const upload = async () => {
    setUploading(true);
    const total = { saved: 0, unchanged: 0, held: 0, unknown: [], invalid: [] };
    try {
      for (const batch of inBatches(parsed.ok)) {
        const { data } = await recordScores(event._id, batch);
        total.saved += data.saved;
        total.unchanged += data.unchanged;
        total.held += data.held;
        total.unknown.push(...data.unknown);
        total.invalid.push(...data.invalid);
      }
      setResult(total);
      toast.success(`${total.saved + total.held} scores saved`);
      onDone?.();
    } catch (e) {
      toast.error(errMsg(e, "Upload stopped part-way; uploading again is safe"));
      setResult(total);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <label className={`${ghost} inline-flex items-center gap-2 w-fit`}>
        <Upload size={14} /> Choose CSV
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      </label>
      <p className="text-xs text-subtle-foreground">Columns: <code>email</code> (or <code>enrollment no</code> or <code>username</code>) and <code>score</code> out of {event.maxScore}. An optional <code>attendance</code> column takes Class (or Present), Home, NA (not known) or Absent (no score); left out, a new score shows NA. {event.kind === "oa" ? "Scores from home count here." : "A score from home is shown but doesn't count."} Uploading the same file again only changes scores that differ.</p>
      {parsed && (
        <div className="text-sm">
          <p>{parsed.ok.length} rows ready{parsed.bad.length ? `, ${parsed.bad.length} skipped (data rows ${parsed.bad.slice(0, 10).map((b) => b.rowNumber).join(", ")}${parsed.bad.length > 10 ? "..." : ""})` : ""}.</p>
          <table className="mt-2 text-xs text-foreground/85">
            <tbody>
              {parsed.ok.slice(0, 5).map((r, i) => (
                <tr key={i}><td className="pr-4">{r.email || r.username || r.enrollmentNo}</td><td>{r.score}{r.attendance && ` · ${r.attendance}`}</td></tr>
              ))}
            </tbody>
          </table>
          <button disabled={uploading || !parsed.ok.length} onClick={upload} className={`${primary} mt-3`}>
            {uploading ? "Uploading..." : `Save ${parsed.ok.length} scores`}
          </button>
        </div>
      )}
      {result && (
        <div className="text-sm rounded-lg bg-foreground/5 p-3">
          <p>Saved {result.saved}, unchanged {result.unchanged}.</p>
          {result.held > 0 && <p>Kept for {result.held} students who haven&apos;t joined yet. Each score is added when the student signs in.</p>}
          {result.unknown.length > 0 && <p className="text-warning">Not saved, no match on the student list or a college email: {result.unknown.join(", ")}</p>}
          {result.invalid.length > 0 && <p className="text-destructive">Invalid rows (score above {event.maxScore} or missing, or an attendance other than Class, Present, Home, NA or Absent): {result.invalid.length}</p>}
        </div>
      )}
    </div>
  );
}

function Results({ event, passMark }) {
  const [results, setResults] = useState(null);
  useEffect(() => {
    listEventResults(event._id)
      .then((d) => setResults(d.results))
      .catch((e) => toast.error(errMsg(e, "Couldn't load results")));
  }, [event]);
  if (!results) return <p className="mt-3 text-sm text-subtle-foreground">Loading...</p>;
  const taken = results.filter((r) => r.attendance !== "absent").length;
  const passed = results.filter((r) => r.highest != null && r.highest >= passMark).length;
  return (
    <div className="mt-3 text-sm">
      <p className="font-semibold">
        {taken} took it{taken < results.length && ` · ${results.length - taken} absent`}
        {passMark != null && ` · ${passed} of these ${results.length} passed`}
      </p>
      <p className="text-subtle-foreground">
        Highest and average cover {event.kind === "oa" ? "every Juspay mock OA" : "every attempt at this level, except those from home"}.
        {event.heldCount > 0 && ` ${event.heldCount} haven't joined yet, so check those emails for typos.`}
      </p>
      <ul className="mt-2 max-h-96 overflow-y-auto">
        {results.map((r) => (
          <li key={r.email} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border py-2.5 pr-3">
            <span className="min-w-0 break-words">
              {r.name && <span className="block">{r.name}</span>}
              <span className={r.name ? "text-xs text-subtle-foreground" : ""}>{r.email}{r.enrollmentNo && ` · ${r.enrollmentNo}`}</span>
              <span className="block text-xs text-subtle-foreground">{r.attendance === "absent" ? "Absent" : `${r.score} / ${event.maxScore} here · ${PLACES[r.attendance]}${r.attendance === "home" && event.kind !== "oa" ? ", doesn't count" : ""}`}{r.joined ? "" : " · not joined yet"}</span>
            </span>
            {passMark != null
              ? <EventResult passMark={passMark} highest={r.highest} average={r.average} />
              : <span className="text-muted-foreground">{r.highest == null ? "No score that counts" : `Highest ${r.highest}% · Average ${r.average}%`}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewtonScores() {
  const [levels, setLevels] = useState([]);
  const [events, setEvents] = useState(null);
  const [open, setOpen] = useState(null); // { id, view: "upload" | "results" | "edit" }
  const toggle = (id, view) => setOpen(open?.id === id && open.view === view ? null : { id, view });

  // undefined when this level has no requirement of that kind
  const passMarkOf = (ev) =>
    levels.find((l) => l.level === ev.level)?.criteria.find((c) => c.type === "event_score" && c.eventKind === ev.kind)?.minPercent;

  const load = useCallback(async () => {
    try {
      const data = await listEvents();
      setLevels(data.levels);
      setEvents(data.events);
    } catch (err) {
      toast.error(errMsg(err, "Couldn't load events"));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <SheetSync onApplied={load} />
      {levels.length > 0 && <NewEventForm levels={levels} onCreated={load} />}
      {levels.length > 0 && <PassMarks levels={levels} onSaved={load} />}
      {!events ? <Empty>Loading...</Empty> : !events.length ? <Empty>No events yet.</Empty> : events.map((ev) => (
        <div key={ev._id} className={card}>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <p className="font-semibold">{ev.title}</p>
              <p className="text-xs text-subtle-foreground">{ev.kind === "oa" ? "Juspay mock OA" : `Milestone ${ev.level} · ${ev.kind}`} · {ev.heldAt ? new Date(ev.heldAt).toLocaleDateString() : "date to be confirmed"} · out of {ev.maxScore} · {ev.resultsFinal ? "all results in" : "more results to come"}</p>
              <p className="mt-1 text-sm font-semibold">{passMarkOf(ev) == null ? `Doesn't count towards ${ev.kind === "oa" ? "any milestone" : `Milestone ${ev.level}`}` : `Pass mark ${passMarkOf(ev)}%`}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {ev.scoreCount + ev.heldCount > 0 && (
                <button onClick={() => toggle(ev._id, "results")} className={ghost}>
                  {open?.id === ev._id && open.view === "results" ? "Close" : `Results (${ev.scoreCount + ev.heldCount})`}
                </button>
              )}
              <button onClick={() => toggle(ev._id, "edit")} className={ghost}>
                {open?.id === ev._id && open.view === "edit" ? "Close" : "Edit"}
              </button>
              <button onClick={() => toggle(ev._id, "upload")} className={ghost}>
                {open?.id === ev._id && open.view === "upload" ? "Close" : "Upload scores"}
              </button>
            </div>
          </div>
          {open?.id === ev._id && open.view === "upload" && <UploadScores event={ev} onDone={load} />}
          {open?.id === ev._id && open.view === "edit" && <EditEvent event={ev} onSaved={() => { setOpen(null); load(); }} />}
          {open?.id === ev._id && open.view === "results" && <Results event={ev} passMark={passMarkOf(ev)} />}
        </div>
      ))}
      <p className="text-xs text-subtle-foreground">A retest is a new event for the same level. Each student's best attempt counts.</p>
    </div>
  );
}

export default NewtonScores;
