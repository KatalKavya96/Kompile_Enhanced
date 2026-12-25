import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { CheckCircle2, Circle } from "lucide-react";
import { listSubmissions, approveSubmission, rejectSubmission } from "../../api/admin.api.js";
import { card, input, primary, danger, ghost, fmtDate, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import StudentName from "../../components/milestones/StudentName";
import EventResult from "../../components/milestones/EventResult";
import { milestoneColor } from "../../lib/milestoneColor";

function Snapshot({ snapshot }) {
  if (!snapshot?.criteria?.length) return <p className="text-xs text-subtle-foreground">No automatic requirements for this level.</p>;
  return (
    <ul className="text-sm flex flex-col gap-1">
      {snapshot.criteria.map((c) => (
        <li key={c.label} className="flex flex-wrap items-center gap-2">
          {c.met ? <CheckCircle2 size={14} className="text-success" /> : <Circle size={14} className="text-subtle-foreground" />}
          <span className="text-foreground/85">{c.label}</span>
          {c.type === "event_score"
            ? <EventResult passMark={c.target} highest={c.current} average={c.average} />
            : <span className="text-subtle-foreground">({c.current ?? "-"} / {c.target ?? "-"})</span>}
        </li>
      ))}
    </ul>
  );
}

function ReviewQueue({ onChanged }) {
  const [status, setStatus] = useState("pending");
  const [items, setItems] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems((await listSubmissions(status)).submissions);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load reviews"));
    }
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const act = async (id, kind) => {
    setBusy(id);
    try {
      const res = kind === "approve" ? await approveSubmission(id, notes[id]) : await rejectSubmission(id, notes[id]);
      toast.success(res.message);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e, "Action failed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2">
        {["pending", "approved", "rejected"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={s === status ? primary : ghost}>
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      {!items ? <Empty>Loading...</Empty> : !items.length ? <Empty>Nothing here.</Empty> : items.map((s) => (
        <div key={s._id} className={card}>
          <div className="flex flex-wrap justify-between gap-2 mb-3">
            <div>
              <p className="font-semibold">
                <StudentName name={s.userId?.fullname || s.userId?.username} level={s.userId?.milestone} />{" "}
                <span className="text-subtle-foreground font-normal">@{s.userId?.username}</span>
              </p>
              <p className="text-xs text-subtle-foreground">{s.userId?.email} · sent {fmtDate(s.createdAt)}</p>
            </div>
            <span className="flex items-center gap-2 text-lg font-bold" style={{ color: milestoneColor(s.level) }}>
              <MilestoneBadge level={s.level} size={36} /> Milestone {s.level}
            </span>
          </div>
          <Snapshot snapshot={s.snapshot} />
          {s.status === "pending" ? (
            <div className="flex flex-wrap gap-2 mt-4">
              <input
                className={`${input} flex-1 min-w-48`}
                placeholder="Note (required to decline)"
                maxLength={500}
                value={notes[s._id] || ""}
                onChange={(e) => setNotes((n) => ({ ...n, [s._id]: e.target.value }))}
              />
              <button disabled={busy === s._id} onClick={() => act(s._id, "approve")} className={primary}>Approve</button>
              <button disabled={busy === s._id || !notes[s._id]?.trim()} onClick={() => act(s._id, "reject")} className={danger}>Decline</button>
            </div>
          ) : (
            <p className="text-xs text-subtle-foreground mt-3">Reviewed {fmtDate(s.reviewedAt)}{s.note ? ` · ${s.note}` : ""}</p>
          )}
        </div>
      ))}
      <p className="text-xs text-subtle-foreground">Approving checks every requirement again against current data, so a corrected score can block it.</p>
    </div>
  );
}

export default ReviewQueue;
