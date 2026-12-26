import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { RefreshCw } from "lucide-react";
import { getScoreSheet, previewSheetSync, recordScores, startSheetSync } from "../../api/admin.api.js";
import { inBatches, PLACES } from "../../lib/scores.js";
import { card, input, primary, ghost, errMsg } from "./ui.js";

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const mark = ({ score, attendance }) => (attendance === "absent" ? "Absent" : `${score} · ${PLACES[attendance]}`);
// The words an upload takes, which has none for "unknown" but NA.
const toRow = ({ enrollmentNo, score, attendance }) => ({ enrollmentNo, score, attendance: attendance === "unknown" ? "na" : attendance });

function Student({ name, enrollmentNo, email, children }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-2 pr-3 last:border-b-0">
      <span className="min-w-0 break-words">{name || email} <span className="text-xs text-subtle-foreground">{enrollmentNo}</span></span>
      <span className="tabular-nums">{children}</span>
    </li>
  );
}

function Group({ title, items, open = false, children }) {
  if (!items.length) return null;
  return (
    <details open={open} className="mt-3">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <ul className="mt-1 max-h-72 overflow-y-auto">{items.map(children)}</ul>
    </details>
  );
}

function Column({ column }) {
  const { label, reason, event, changes, unchanged, unknown, problems, missing } = column;
  if (!event) {
    return (
      <section className="border-t border-border py-5 text-sm">
        <h4 className="font-semibold">{label}</h4>
        <p className="mt-1 text-warning">Not synced. {reason}</p>
      </section>
    );
  }
  const changed = changes.filter((c) => c.before);
  const added = changes.filter((c) => !c.before);
  const quiet = !changes.length && !unknown.length && !problems.length && !missing.length;
  return (
    <section className="border-t border-border py-5 text-sm">
      <h4 className="font-semibold">{event.title} <span className="font-normal text-subtle-foreground">from {label}, out of {event.maxScore}</span></h4>
      <p className="mt-1 text-muted-foreground">
        {quiet ? `No changes. All ${unchanged} marks already match.` : `${added.length} new, ${changed.length} changed, ${unchanged} already match.`}
      </p>
      <Group title={`${count(changed.length, "mark")} would change`} items={changed} open>
        {(c) => <Student key={c.email} {...c}>{mark(c.before)} → <b>{mark(c)}</b></Student>}
      </Group>
      <Group title={count(added.length, "new mark")} items={added}>
        {(c) => <Student key={c.email} {...c}><b>{mark(c)}</b></Student>}
      </Group>
      <Group title={`${count(problems.length, "row")} skipped, please check the sheet`} items={problems} open>
        {(p) => <li key={p.line} className="py-1 text-warning">Row {p.line}: {p.problem}</li>}
      </Group>
      <Group title={`${count(unknown.length, "enrollment number")} not on the student list`} items={unknown} open>
        {(n) => <li key={n} className="py-1 text-warning">{n}</li>}
      </Group>
      <Group title={`${count(missing.length, "mark")} on the site with none to read in the sheet, kept as ${missing.length === 1 ? "it is" : "they are"}`} items={missing}>
        {(m) => <Student key={m.email} {...m}>{mark(m)}</Student>}
      </Group>
    </section>
  );
}

function Preview({ preview, onClose, onApplied }) {
  const [saving, setSaving] = useState(false);
  const columns = preview.columns.filter((c) => c.event);
  const total = columns.reduce((sum, c) => sum + c.changes.length, 0);
  const unclear = preview.columns.some((c) => !c.event || c.problems.length || c.unknown.length);
  const nothing = unclear ? "Nothing to save. Some of the sheet couldn't be used, as shown below." : "Everything already matches the sheet.";

  const apply = async () => {
    setSaving(true);
    let saved = 0;
    let refused = 0;
    try {
      for (const { event, changes } of columns) {
        for (const batch of inBatches(changes.map(toRow))) {
          const { data } = await recordScores(event._id, batch);
          saved += data.saved + data.held;
          refused += data.unknown.length + data.invalid.length;
        }
      }
      if (refused) toast.error(`${count(saved, "mark")} saved, ${refused} not saved. Sync again to see which.`);
      else toast.success(`${count(saved, "mark")} saved`);
      onClose();
    } catch (err) {
      toast.error(`${count(saved, "mark")} saved, then it stopped: ${errMsg(err, "the site didn't answer")}. Sync again to finish.`);
      onClose();
    } finally {
      onApplied();
    }
  };

  return (
    <div className="mt-5">
      <p className="text-sm font-medium">{total ? `${count(total, "mark")} would change on the site. Nothing is saved yet.` : nothing}</p>
      <p className="mt-1 text-xs text-subtle-foreground">{preview.title}, tab {preview.tab}</p>
      <div className="mt-4">{preview.columns.map((c, i) => <Column key={i} column={c} />)}</div>
      <div className="flex flex-wrap gap-3 border-t border-border pt-5">
        {total > 0 && <button disabled={saving} onClick={apply} className={primary}>{saving ? "Saving..." : `Apply ${count(total, "change")}`}</button>}
        <button disabled={saving} onClick={onClose} className={ghost}>{total ? "Cancel" : "Close"}</button>
      </div>
    </div>
  );
}

function SheetSync({ onApplied }) {
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(params.has("sheetState") ? "Reading the sheet..." : "");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const answered = useRef(false);

  useEffect(() => {
    getScoreSheet()
      .then((d) => { setSheet(d); setLink(d.link); })
      .catch((e) => setError(errMsg(e, "Couldn't load the marks sheet")));
  }, []);

  // Back from Google. Its code works once, so it is used once and leaves the address.
  useEffect(() => {
    const state = params.get("sheetState");
    if (!state || answered.current) return;
    answered.current = true;
    const code = params.get("sheetCode");
    setParams({}, { replace: true });
    previewSheetSync({ state, code })
      .then(setPreview)
      .catch((e) => setError(errMsg(e, "Couldn't read the sheet")))
      .finally(() => setBusy(""));
  }, [params, setParams]);

  const start = async (e) => {
    e.preventDefault();
    setBusy("Opening Google...");
    setError("");
    try {
      window.location.assign((await startSheetSync(link)).url);
    } catch (err) {
      setError(errMsg(err, "Couldn't start the sync"));
      setBusy("");
    }
  };

  if (!sheet?.available && !error) return null;
  return (
    <section className={card} aria-label="Sync marks from Google Sheets">
      <h3 className="font-semibold">Sync marks from Google Sheets</h3>
      <p className="mt-1 text-xs text-subtle-foreground">You see every change first, and nothing is saved until you press Apply. Google asks to let this site view your sheets; it is used for this one read and never kept.</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {preview ? (
        <Preview preview={preview} onClose={() => setPreview(null)} onApplied={onApplied} />
      ) : (
        <form onSubmit={start} className="mt-4 flex flex-wrap gap-3">
          <input aria-label="Link to the marks sheet" type="url" required maxLength={500} placeholder="Paste the sheet's link" value={link} onChange={(e) => setLink(e.target.value)} className={`${input} min-w-48 flex-1`} />
          <button disabled={Boolean(busy)} className={`${primary} inline-flex items-center gap-2`}><RefreshCw size={14} /> {busy || "Sync from sheet"}</button>
        </form>
      )}
    </section>
  );
}

export default SheetSync;
