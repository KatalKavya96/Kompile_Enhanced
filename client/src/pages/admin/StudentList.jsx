import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Copy, Upload, X } from "lucide-react";
import { listNotJoined, removeFromRoster, uploadRoster } from "../../api/admin.api.js";
import { parseCsv, toRosterRows } from "../../lib/csv.js";
import { card, ghost, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const BATCH = 100;

// The uploaded list of everyone who should be on LCC DSA, and who is missing.
function StudentList({ onChanged }) {
  const [missing, setMissing] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    try {
      setMissing((await listNotJoined()).students);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the student list"));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again after a fix
    if (!file) return;
    if (file.size > 1024 * 1024) return toast.error("Keep the file under 1 MB");
    const { ok, skipped } = toRosterRows(parseCsv(await file.text()).rows);
    if (!ok.length) return toast.error("The CSV needs an 'email' column");
    setUploading(true);
    const total = { added: 0, updated: 0, invalid: [], conflicts: [], skipped };
    try {
      for (let i = 0; i < ok.length; i += BATCH) {
        const saved = await uploadRoster(ok.slice(i, i + BATCH));
        total.added += saved.added;
        total.updated += saved.updated;
        total.invalid.push(...saved.invalid);
        total.conflicts.push(...saved.conflicts);
      }
      toast.success("Student list saved");
    } catch (err) {
      toast.error(errMsg(err, "Upload stopped part-way; uploading again is safe"));
    } finally {
      setResult(total);
      setUploading(false);
      load();
      onChanged?.();
    }
  };

  const remove = async (email) => {
    try {
      await removeFromRoster(email);
      setMissing((list) => list.filter((s) => s.email !== email));
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't remove them"));
    }
  };

  const copyEmails = async () => {
    try {
      await navigator.clipboard.writeText(missing.map((s) => s.email).join(", "));
      toast.success(`${missing.length} emails copied`);
    } catch {
      toast.error("Your browser blocked copying");
    }
  };

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Not joined yet{missing ? ` (${missing.length})` : ""}</h2>
        <div className="flex flex-wrap gap-2">
          {missing?.length > 0 && (
            <button onClick={copyEmails} className={`${ghost} inline-flex items-center gap-2`}><Copy size={14} /> Copy emails</button>
          )}
          <label className={`${ghost} inline-flex items-center gap-2 focus-within:outline focus-within:outline-2 focus-within:outline-brand`}>
            <Upload size={14} /> {uploading ? "Uploading..." : "Upload student list"}
            <input type="file" accept=".csv,text/csv" className="sr-only" disabled={uploading} onChange={onFile} />
          </label>
        </div>
      </div>
      <p className="text-xs text-subtle-foreground">
        CSV columns: <code>email</code>, and optionally <code>enrollment no</code>, <code>name</code>, <code>group</code> and <code>batch</code> (such as 2024-28). Uploading again adds new people and updates the rest, but never changes an enrollment number.
      </p>
      {result && (
        <p className="text-sm text-foreground/85">
          Added {result.added}, already listed {result.updated}.
          {result.skipped > 0 && ` ${result.skipped} rows had no email.`}
          {result.invalid.length > 0 && <span className="text-warning"> Not university emails: {result.invalid.join(", ")}</span>}
        </p>
      )}
      {result?.conflicts.length > 0 && (
        <div className="text-sm text-warning">
          <p>Enrollment numbers not saved ({result.conflicts.length}):</p>
          <ul className="mt-1 max-h-48 overflow-y-auto">
            {result.conflicts.map((c) => <li key={`${c.email}:${c.enrollmentNo}`}>{c.email}, {c.enrollmentNo}: {c.reason}</li>)}
          </ul>
        </div>
      )}
      {!missing ? <Empty>Loading...</Empty> : !missing.length ? (
        <p className="text-sm text-muted-foreground">Nobody is missing from the uploaded list.</p>
      ) : (
        <ul className="max-h-72 overflow-y-auto text-sm divide-y divide-border">
          {missing.map((s) => (
            <li key={s.email} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 break-words">
                {s.fullname || s.email}
                {s.fullname && <span className="block text-xs text-subtle-foreground">{s.email}{s.enrollmentNo && ` · ${s.enrollmentNo}`}</span>}
              </span>
              {s.group && <span className="text-xs text-muted-foreground">{s.group}</span>}
              <button onClick={() => remove(s.email)} className={ghost} aria-label={`Remove ${s.email} from the list`}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default StudentList;
