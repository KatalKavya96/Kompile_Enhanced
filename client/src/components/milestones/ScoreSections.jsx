import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Lock, XCircle } from "lucide-react";
import Card from "../Profile/stats/Card.jsx";
import Rows from "../Profile/stats/Rows.jsx";
import EventList from "./EventList";
import ScoreRing from "./ScoreRing";
import { milestoneColor } from "../../lib/milestoneColor";

const KINDS = { contest: "Contests", mock: "Mocks" };

// The words and icon say it too, so a pass doesn't depend on colour.
function Highest({ highest, passMark }) {
  if (highest == null) return "NA";
  if (passMark == null) return `${highest}%`;
  const passed = highest >= passMark;
  const Icon = passed ? CheckCircle2 : XCircle;
  return (
    <span className={`inline-flex items-center gap-1 ${passed ? "text-success" : "text-destructive"}`}>
      {highest}% <Icon size={14} aria-hidden="true" /><span className="sr-only">{passed ? "passed" : "not passed yet"}</span>
    </span>
  );
}

function RingRow({ label, held, taken, average, highest, passMark = null, color, events }) {
  return (
    <div className="flex items-center gap-7">
      <ScoreRing label={label} average={average} passMark={passMark} color={color} events={events} />
      <Rows
        rows={[
          { label: "Highest", value: <Highest highest={highest} passMark={passMark} /> },
          ...(passMark == null ? [] : [{ label: "Pass mark", value: `${passMark}%` }]),
          { label: "Held", value: held },
          { label: "Taken", value: taken },
        ]}
      />
    </div>
  );
}

// One card for every milestone; the buttons switch it. It opens on the
// milestone the student is working towards; later ones are locked unless they
// already hold a score. Scores are private: the server
// sends them only to the student and admins.
export function MilestoneScores({ milestones, actual, linked = false }) {
  const [picked, setPicked] = useState(null);
  const current = milestones.find((m) => m.level === (picked ?? actual + 1)) ?? milestones.at(-1);
  if (!current) return null;
  const { level, name, kinds, events } = current;
  const isLocked = (m) => m.level > actual + 1 && !m.kinds.some((k) => k.taken);
  const locked = isLocked(current);
  return (
    <Card title="Milestone scores">
      <div role="group" aria-label="Milestone" className="mb-6 grid grid-cols-5 gap-2">
        {milestones.map((m) => {
          const selected = m.level === level;
          const color = milestoneColor(m.level);
          return (
            <button
              key={m.level}
              type="button"
              aria-pressed={selected}
              aria-label={isLocked(m) ? `${m.name}, locked` : m.name}
              onClick={() => setPicked(m.level)}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-2 text-sm font-semibold ${selected ? "" : "border-border text-muted-foreground hover:text-foreground"}`}
              style={selected ? { borderColor: color, background: `color-mix(in oklab, ${color} 15%, transparent)` } : undefined}
            >
              M{m.level}{isLocked(m) && <Lock size={12} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <h3 className="mb-4 text-sm font-semibold">{name}</h3>
      {locked && (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Lock size={16} aria-hidden="true" /> Pass Milestone {level - 1} to unlock
        </p>
      )}
      {!locked && !kinds.length && <p className="text-sm text-subtle-foreground">No contest or mock held for this milestone.</p>}
      {!locked && <div className="grid items-start gap-x-12 gap-y-6 @2xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          {kinds.map((k) => (
            <div key={k.kind}>
              {kinds.length > 1 && <h4 className="mb-3 text-xs text-subtle-foreground">{KINDS[k.kind]}</h4>}
              <RingRow {...k} label={`${name} ${KINDS[k.kind].toLowerCase()}`} color={milestoneColor(level)} events={events.filter((e) => e.kind === k.kind)} />
            </div>
          ))}
        </div>
        {events.length > 0 && <div className="border-t border-border pt-5 @2xl:border-t-0 @2xl:pt-0"><EventList events={events} linked={linked} /></div>}
      </div>}
    </Card>
  );
}

// The Juspay mock OAs, which never count towards a milestone. `linked` is for
// the student's own card: it leads to the Scores page.
export function OaScores({ oa, linked = false }) {
  return (
    <Card
      title="Juspay mock OAs"
      aside={linked && oa.held > 0 && <Link to="/workspace/scores" className="text-sm font-semibold text-brand">All scores</Link>}
    >
      {!oa.held ? <p className="text-sm text-subtle-foreground">None held yet</p> : (
        <div className="grid items-start gap-x-12 gap-y-6 @2xl:grid-cols-2">
          <div className="flex items-center gap-7">
            <ScoreRing label="Juspay mock OAs" average={oa.average} color="var(--brand)" events={oa.events} />
            <Rows
              rows={[
                { label: "Highest", value: <Highest highest={oa.highest} passMark={null} /> },
                { label: "Attended", value: `${oa.taken} of ${oa.held}` },
              ]}
            />
          </div>
          <div className="border-t border-border pt-5 @2xl:border-t-0 @2xl:pt-0"><EventList events={oa.events} linked={linked} /></div>
        </div>
      )}
    </Card>
  );
}
