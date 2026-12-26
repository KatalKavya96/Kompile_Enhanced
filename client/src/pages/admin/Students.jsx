import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { BadgeCheck, Download } from "lucide-react";
import { downloadProgress, listStudents } from "../../api/admin.api.js";
import { batchLabel, batchOptions } from "../../lib/batch.js";
import { saveFile } from "../../lib/saveFile.js";
import { card, input, primary, ghost, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";
import StudentDetail from "./StudentDetail.jsx";
import ListAccess from "./ListAccess.jsx";
import StudentList from "./StudentList.jsx";
import StudentName from "../../components/milestones/StudentName";

const fmtDay = (date) => (date ? new Date(date).toLocaleDateString() : "never");

function Students({ onOverviewChanged }) {
  const [filters, setFilters] = useState({ q: "", verified: "", year: "", ready: "", page: 1 });
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [listVersion, setListVersion] = useState(0); // reloads "Who can join"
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

  const refresh = () => {
    load();
    onOverviewChanged?.();
  };

  const download = async () => {
    setDownloading(true);
    try {
      saveFile(await downloadProgress(), `lcc-dsa-progress-${new Date().toISOString().slice(0, 10)}.csv`);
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
      <ListAccess key={listVersion} onChanged={refresh} />
      <StudentList onChanged={() => { setListVersion((v) => v + 1); refresh(); }} />
      {selected && <StudentDetail id={selected} onClose={() => setSelected(null)} onChanged={refresh} />}
    </div>
  );
}

export default Students;
