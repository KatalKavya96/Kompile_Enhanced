import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { Upload } from "lucide-react";
import { listEvents, createEvent, recordScores, getLevels } from "../../api/admin.api.js";
import { parseCsv, toScoreRows } from "../../lib/csv.js";
import { card, input, primary, ghost, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const BATCH = 200;

function NewEventForm({ levels, onCreated }) {
  const [form, setForm] = useState({ level: "1", kind: "contest", title: "", heldAt: "", maxScore: "100" });
  const [saving, setSaving] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEvent({ ...form, level: Number(form.level), maxScore: Number(form.maxScore) });
      toast.success("Event created");
      setForm((f) => ({ ...f, title: "", heldAt: "" }));
      onCreated();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't create event"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className={`${card} grid gap-5 sm:grid-cols-6`}>
      <h3 className="sm:col-span-6 font-semibold">New Newton contest or mock</h3>
      <select name="level" value={form.level} onChange={set} className={input}>
        {levels.map((l) => <option key={l.level} value={l.level}>{l.name}</option>)}
      </select>
      <select name="kind" value={form.kind} onChange={set} className={input}>
        <option value="contest">Contest</option>
        <option value="mock">Mock</option>
      </select>
      <input name="title" required maxLength={120} placeholder="Title, e.g. M1 contest (retest)" value={form.title} onChange={set} className={`${input} sm:col-span-2`} />
      <input name="heldAt" type="date" required value={form.heldAt} onChange={set} className={input} />
      <input name="maxScore" type="number" min="1" required value={form.maxScore} onChange={set} className={input} title="Maximum score" />
      <button disabled={saving} className={`${primary} sm:col-span-6 justify-self-start`}>{saving ? "Creating..." : "Create event"}</button>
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
    if (!headers.includes("email") && !headers.includes("username")) return toast.error("The CSV needs an 'email' or 'username' column");
    setParsed(toScoreRows(rows));
    setResult(null);
  };

  const upload = async () => {
    setUploading(true);
    const total = { saved: 0, unchanged: 0, unknown: [], invalid: [] };
    try {
      for (let i = 0; i < parsed.ok.length; i += BATCH) {
        const { data } = await recordScores(event._id, parsed.ok.slice(i, i + BATCH));
        total.saved += data.saved;
        total.unchanged += data.unchanged;
        total.unknown.push(...data.unknown);
        total.invalid.push(...data.invalid);
      }
      setResult(total);
      toast.success(`${total.saved} scores saved`);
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
      <p className="text-xs text-subtle-foreground">Columns: <code>email</code> (or <code>username</code>) and <code>score</code> out of {event.maxScore}. Uploading the same file again only changes scores that differ.</p>
      {parsed && (
        <div className="text-sm">
          <p>{parsed.ok.length} rows ready{parsed.bad.length ? `, ${parsed.bad.length} skipped (data rows ${parsed.bad.slice(0, 10).map((b) => b.rowNumber).join(", ")}${parsed.bad.length > 10 ? "..." : ""})` : ""}.</p>
          <table className="mt-2 text-xs text-foreground/85">
            <tbody>
              {parsed.ok.slice(0, 5).map((r, i) => (
                <tr key={i}><td className="pr-4">{r.email || r.username}</td><td>{r.score}</td></tr>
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
          {result.unknown.length > 0 && <p className="text-warning">No student found for: {result.unknown.join(", ")}</p>}
          {result.invalid.length > 0 && <p className="text-destructive">Invalid rows (score above {event.maxScore} or missing): {result.invalid.length}</p>}
        </div>
      )}
    </div>
  );
}

function NewtonScores() {
  const [levels, setLevels] = useState([]);
  const [events, setEvents] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    try {
      const [l, e] = await Promise.all([getLevels(), listEvents()]);
      setLevels(l.levels);
      setEvents(e.events);
    } catch (err) {
      toast.error(errMsg(err, "Couldn't load events"));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-6">
      {levels.length > 0 && <NewEventForm levels={levels} onCreated={load} />}
      {!events ? <Empty>Loading...</Empty> : !events.length ? <Empty>No events yet.</Empty> : events.map((ev) => (
        <div key={ev._id} className={card}>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <p className="font-semibold">{ev.title}</p>
              <p className="text-xs text-subtle-foreground">Milestone {ev.level} · {ev.kind} · {new Date(ev.heldAt).toLocaleDateString()} · out of {ev.maxScore}</p>
            </div>
            <button onClick={() => setOpen(open === ev._id ? null : ev._id)} className={ghost}>
              {open === ev._id ? "Close" : "Upload scores"}
            </button>
          </div>
          {open === ev._id && <UploadScores event={ev} />}
        </div>
      ))}
      <p className="text-xs text-subtle-foreground">A retest is a new event for the same level. Each student's best attempt counts.</p>
    </div>
  );
}

export default NewtonScores;
