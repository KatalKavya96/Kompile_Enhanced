import MilestoneBadge from "./MilestoneBadge";
import { milestoneColor } from "../../lib/milestoneColor";
import "./milestones.css";

// A student's name the way the whole site shows it. `level` is the approved
// milestone, never the predicted one, which only the student and admins see.
// The badge says the level too, so it doesn't depend on colour or movement.
// `admin` adds the LCC Admin tag, so people can see who runs LCC DSA.
export default function StudentName({ name, level = 0, badge = true, admin = false, className = "" }) {
  const tag = admin && (
    <span className="shrink-0 whitespace-nowrap rounded bg-brand/15 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand">LCC Admin</span>
  );
  if (!level) {
    if (!tag) return <span className={`truncate ${className}`}>{name}</span>;
    return (
      <span className={`inline-flex max-w-full min-w-0 items-center gap-1.5 align-bottom ${className}`}>
        <span className="truncate">{name}</span>
        {tag}
      </span>
    );
  }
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
      {tag}
    </span>
  );
}
