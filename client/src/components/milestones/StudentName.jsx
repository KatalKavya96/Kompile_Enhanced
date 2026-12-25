import MilestoneBadge from "./MilestoneBadge";
import { milestoneColor } from "../../lib/milestoneColor";
import "./milestones.css";

// A student's name the way the whole site shows it. `level` is the approved
// milestone, never the predicted one, which only the student and admins see.
// The badge says the level too, so it doesn't depend on colour or movement.
export default function StudentName({ name, level = 0, badge = true, className = "" }) {
  if (!level) return <span className={`truncate ${className}`}>{name}</span>;
  return (
    <span className={`inline-flex max-w-full min-w-0 items-center gap-1.5 align-bottom ${className}`}>
      <span className="ms-name" data-level={level}>
        <span className="ms-name-text" style={{ color: milestoneColor(level) }}>{name}</span>
        <span className="ms-sweep" aria-hidden="true"><span data-name={name} /></span>
      </span>
      {badge && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold" style={{ color: milestoneColor(level) }}>
          <MilestoneBadge level={level} size={22} />
          <span aria-hidden="true">M{level}</span>
        </span>
      )}
    </span>
  );
}
