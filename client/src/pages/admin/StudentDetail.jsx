import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { X } from "lucide-react";
import { getStudent, setStudentLeetcode } from "../../api/admin.api.js";
import { card, input, primary, ghost, fmtDate, errMsg } from "./ui.js";
import PassStudent from "./PassStudent.jsx";
import { SHOW_OA_MOCKS } from "../../lib/features.js";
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

export default StudentDetail;
