import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { BadgeCheck, Download, X } from "lucide-react";
import { downloadProgress, listStudents, getStudent, setStudentLeetcode } from "../../api/admin.api.js";
import { SHOW_OA_MOCKS } from "../../lib/features.js";
import { batchLabel, batchOptions } from "../../lib/batch.js";
import { card, input, primary, ghost, fmtDate, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";
import PassStudent from "./PassStudent.jsx";
import StudentList from "./StudentList.jsx";
import EventList from "../../components/milestones/EventList";
import EventResult from "../../components/milestones/EventResult";
import { OaScores } from "../../components/milestones/ScoreSections";
import StudentName from "../../components/milestones/StudentName";

function StudentDetail({ id, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [handle, setHandle] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getStudent(id));
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load student"));
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const changeHandle = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await setStudentLeetcode(id, { handle, reason });
      toast.success(res.message);
      setHandle("");
      setReason("");
      await load();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't change it"));
    } finally {
      setSaving(false);
    }
  };

  const milestoneEvents = data?.events.filter((e) => e.kind !== "oa") ?? [];
  const lc = data?.user.connectedPlatforms?.find((p) => p.platform === "leetcode");
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end" onClick={onClose}>
      <div className="w-full max-w-xl h-full overflow-y-auto bg-background border-l border-border p-8 max-sm:p-5 text-foreground flex flex-col gap-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-xl font-bold"><StudentName name={data?.user.fullname || data?.user.username || "..."} level={data?.evaluation.actual} /></h2>
            <p className="text-sm text-subtle-foreground">{data?.user.email}{data?.user.enrollmentNo && ` · ${data.user.enrollmentNo}`}</p>
          </div>
          <button onClick={onClose} className={ghost} aria-label="Close"><X size={16} /></button>
        </div>
        {data && (
          <>
            <div className={card}>
              <p className="text-sm">LeetCode: <b>{lc?.username || "-"}</b> {lc?.isVerified ? <span className="text-success">verified</span> : <span className="text-warning">not verified</span>}</p>
              <p className="text-sm mt-1">Achieved: <b>M{data.evaluation.actual}</b> · Predicted: <b>M{data.evaluation.predicted}</b></p>
              <ul className="mt-3 text-xs text-muted-foreground flex flex-col gap-1">
                {data.evaluation.levels.map((l) => (
                  <li key={l.level}>{l.name}: {l.awarded ? "awarded" : `${l.criteria.filter((c) => c.met).length}/${l.criteria.length} requirements met`}</li>
                ))}
              </ul>
            </div>
            <PassStudent
              student={data.user}
              evaluation={data.evaluation}
              requested={data.submissions.some((s) => s.status === "pending" && s.level === data.evaluation.nextLevel)}
              onPassed={async () => { await load(); onChanged(); }}
            />
            <div className={card}>
              <h3 className="font-semibold mb-2">Newton scores</h3>
              {!milestoneEvents.length ? <p className="text-sm text-subtle-foreground">None held yet.</p> : <EventList events={milestoneEvents} />}
              {data.evaluation.levels.flatMap((l) =>
                l.criteria.filter((c) => c.attempts).map((c) => (
                  <p key={`${l.level}:${c.label}`} className="text-sm mt-3">{c.label}<br /><EventResult passMark={c.target} highest={c.current} average={c.average} /></p>
                )),
              )}
            </div>
            {SHOW_OA_MOCKS && <OaScores oa={data.scores.oa} />}
            <form onSubmit={changeHandle} className={`${card} flex flex-col gap-2`}>
              <h3 className="font-semibold">Change LeetCode account</h3>
              <p className="text-xs text-subtle-foreground">Students can't change it themselves after their first milestone. The student will need to verify again, and this is recorded in the audit log.</p>
              <input className={input} required maxLength={30} placeholder="New LeetCode username" value={handle} onChange={(e) => setHandle(e.target.value)} />
              <input className={input} required minLength={5} maxLength={300} placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button disabled={saving} className={`${primary} w-fit`}>{saving ? "Saving..." : "Change"}</button>
            </form>
            <div className={card}>
              <h3 className="font-semibold mb-2">History</h3>
              {!data.audit.length ? <p className="text-sm text-subtle-foreground">No changes recorded.</p> : (
                <ul className="text-xs text-muted-foreground flex flex-col gap-1.5">
                  {data.audit.map((a) => (
                    <li key={a._id}><span className="text-foreground">{a.action}</span> by {a.actorId?.username || a.actorType} · {fmtDate(a.at)}</li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const fmtDay = (date) => (date ? new Date(date).toLocaleDateString() : "never");

function Students({ onOverviewChanged }) {
  const [filters, setFilters] = useState({ q: "", verified: "", year: "", ready: "", page: 1 });
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ""));
      setData(await listStudents({ ...params, limit: 50 }));
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load students"));
    }
  }, [filters]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const download = async () => {
    setDownloading(true);
    try {
      const url = URL.createObjectURL(await downloadProgress());
      const a = document.createElement("a");
      a.href = url;
      a.download = `lcc-dsa-progress-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Couldn't download the progress file");
    } finally {
      setDownloading(false);
    }
  };

  const set = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value, page: 1 }));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <input name="q" value={filters.q} onChange={set} placeholder="Search name, email, enrollment no or LeetCode" className={`${input} flex-1 min-w-56`} />
        <select name="verified" value={filters.verified} onChange={set} className={input}>
          <option value="">All accounts</option>
          <option value="true">LeetCode verified</option>
          <option value="false">Not verified</option>
        </select>
        <select name="year" aria-label="Batch" value={filters.year} onChange={set} className={input}>
          <option value="">All batches</option>
          {batchOptions().map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button
          aria-pressed={Boolean(filters.ready)}
          onClick={() => setFilters((f) => ({ ...f, ready: f.ready ? "" : "true", page: 1 }))}
          className={filters.ready ? primary : ghost}
        >
          Ready to pass
        </button>
        <button onClick={download} disabled={downloading} className={`${ghost} inline-flex items-center gap-2`}>
          <Download size={14} /> {downloading ? "Preparing..." : "Download everyone (CSV)"}
        </button>
      </div>
      <div className={`${card} p-0 overflow-x-auto`}>
        {!data ? <Empty>Loading...</Empty> : !data.students.length ? <Empty>No students match.</Empty> : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-subtle-foreground text-left">
              <tr>
                {["Student", "Group", "Batch", "LeetCode", "Questions", "Peak", "Predicted", "Achieved", "Last active", "Last sync"].map((h) => (
                  <th key={h} className="px-5 py-4 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.students.map((s) => (
                <tr key={s._id} onClick={() => setSelected(s._id)} className="border-t border-border hover:bg-foreground/[0.03] cursor-pointer">
                  <td className="px-5 py-4">
                    <p className="font-medium whitespace-nowrap"><StudentName name={s.fullname || s.username} level={s.actual} /></p>
                    <p className="text-xs text-subtle-foreground">{s.email}</p>
                    {s.enrollmentNo && <p className="text-xs text-subtle-foreground">{s.enrollmentNo}</p>}
                  </td>
                  <td className="px-5 whitespace-nowrap">{s.group || "-"}</td>
                  <td className="px-5 whitespace-nowrap">{batchLabel(s.graduationYear) || "-"}</td>
                  <td className="px-5">
                    <span className="inline-flex whitespace-nowrap items-center gap-1">
                      {s.leetcode?.handle || "-"}
                      {s.leetcode?.verified && <BadgeCheck size={14} className="shrink-0 text-success" />}
                    </span>
                  </td>
                  <td className="px-5">{s.totalQuestions ?? "-"}</td>
                  <td className="px-5">{s.peakRating ?? "-"}</td>
                  <td className="px-5">{s.predicted ? `M${s.predicted}` : "-"}</td>
                  <td className="px-5">
                    {s.actual ? `M${s.actual}` : "-"}
                    {s.readyFor && <p className="whitespace-nowrap text-xs font-semibold text-success">Ready for M{s.readyFor}</p>}
                  </td>
                  <td className="px-5 text-xs text-subtle-foreground">{fmtDay(s.lastActiveAt)}</td>
                  <td className="px-5 text-xs text-subtle-foreground">{fmtDay(s.lastSyncedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {data && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <button disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} className={ghost}>Previous</button>
          <span>Page {filters.page} of {pages} · {data.total} students</span>
          <button disabled={filters.page >= pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} className={ghost}>Next</button>
        </div>
      )}
      <StudentList onChanged={() => { load(); onOverviewChanged?.(); }} />
      {selected && <StudentDetail id={selected} onClose={() => setSelected(null)} onChanged={() => { load(); onOverviewChanged?.(); }} />}
    </div>
  );
}

export default Students;
