import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { listAudit } from "../../api/admin.api.js";
import { card, input, ghost, fmtDate, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const short = (v) => (v == null ? "" : JSON.stringify(v).slice(0, 160));

function AuditLog() {
  const [action, setAction] = useState("");
  const [entries, setEntries] = useState(null);
  const [cursor, setCursor] = useState(null);

  const load = useCallback(async (before) => {
    try {
      const params = { limit: 50, ...(action ? { action } : {}), ...(before ? { before } : {}) };
      const data = await listAudit(params);
      setEntries((prev) => (before ? [...(prev || []), ...data.entries] : data.entries));
      setCursor(data.nextCursor);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load the audit log"));
    }
  }, [action]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <select value={action} onChange={(e) => setAction(e.target.value)} className={`${input} w-fit`}>
        <option value="">All actions</option>
        <option value="milestone">Milestones and scores</option>
        <option value="announcement">Announcements</option>
        <option value="handle">LeetCode/Codeforces accounts</option>
        <option value="role">Role changes</option>
        <option value="sync">Syncs</option>
        <option value="onboarding">Onboarding</option>
      </select>
      <div className={`${card} p-0 overflow-x-auto`}>
        {!entries ? <Empty>Loading...</Empty> : !entries.length ? <Empty>No entries.</Empty> : (
          <table className="w-full text-xs">
            <thead className="uppercase text-subtle-foreground text-left">
              <tr>{["When", "Action", "By", "Before", "After"].map((h) => <th key={h} className="px-6 py-4 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e._id} className="border-t border-border align-top">
                  <td className="px-6 py-3.5 whitespace-nowrap text-muted-foreground">{fmtDate(e.at)}</td>
                  <td className="px-6 py-3.5 text-foreground">{e.action}</td>
                  <td className="px-6 py-3.5">{e.actorId?.username || e.actorType}</td>
                  <td className="px-6 py-3.5 text-subtle-foreground font-mono break-all">{short(e.before)}</td>
                  <td className="px-6 py-3.5 text-muted-foreground font-mono break-all">{short(e.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {cursor && <button onClick={() => load(cursor)} className={`${ghost} w-fit`}>Load older</button>}
      <p className="text-xs text-subtle-foreground">The audit log can't be edited or deleted, by admins either.</p>
    </div>
  );
}

export default AuditLog;
