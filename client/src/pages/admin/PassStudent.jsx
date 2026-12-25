import { useState } from "react";
import { toast } from "react-hot-toast";
import { awardStudent } from "../../api/admin.api.js";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import { milestoneColor } from "../../lib/milestoneColor";
import Requirements from "./Requirements.jsx";
import { card, primary, ghost, errMsg } from "./ui.js";

function blockedBy(evaluation, next) {
  if (!evaluation.leetcode.verified) return "The student has to verify their LeetCode account first.";
  const missing = next.criteria.filter((c) => !c.met && c.type !== "admin_check").length;
  return missing === 1 ? "1 requirement is still missing." : `${missing} requirements are still missing.`;
}

// Passes a student for their next milestone without waiting for a request.
function PassStudent({ student, evaluation, requested, onPassed }) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const next = evaluation.levels.find((l) => l.level === evaluation.nextLevel);
  if (!next) return null;
  const unchecked = next.criteria.filter((c) => c.type === "admin_check").map((c) => c.label.toLowerCase());

  const pass = async () => {
    setSaving(true);
    try {
      const res = await awardStudent(student._id, next.level);
      toast.success(res.message);
    } catch (e) {
      toast.error(errMsg(e, "Couldn't pass the student"));
    }
    setConfirming(false);
    await onPassed();
    setSaving(false);
  };

  return (
    <section className={`${card} flex flex-col gap-3`} aria-label={`Milestone ${next.level}`}>
      <h3 className="flex items-center gap-2 font-semibold" style={{ color: milestoneColor(next.level) }}>
        <MilestoneBadge level={next.level} size={28} /> Milestone {next.level}
      </h3>
      <Requirements criteria={next.criteria} />
      {!evaluation.canSubmit ? (
        <p className="text-sm text-warning">{blockedBy(evaluation, next)}</p>
      ) : !confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setConfirming(true)} className={primary}>Pass Milestone {next.level}</button>
          {requested && <span className="text-xs text-subtle-foreground">Their request is waiting in Reviews. Passing here settles it.</span>}
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <p>
            {!next.criteria.length && "The site can't check this level, so make sure it's really done. "}
            {unchecked.length > 0 && `The site can't check this, so make sure it's really done: ${unchecked.join(", ")}. `}
            Give Milestone {next.level} to {student.fullname || student.username}? This is permanent and can't be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <button disabled={saving} onClick={pass} className={primary}>{saving ? "Passing..." : "Yes, pass"}</button>
            <button disabled={saving} onClick={() => setConfirming(false)} className={ghost}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

export default PassStudent;
