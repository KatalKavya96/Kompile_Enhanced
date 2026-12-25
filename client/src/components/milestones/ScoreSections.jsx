import Card from "../Profile/stats/Card.jsx";
import EventList from "./EventList";

const KINDS = { contest: ["contest", "contests"], mock: ["mock", "mocks"] };

// "2 contests held, 1 taken" and the average, which leaves out NA scores.
function Summary({ held, taken, average, kind = "mock" }) {
  return (
    <p className="flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground">
      <span>{held} {KINDS[kind][held === 1 ? 0 : 1]} held, {taken} taken</span>
      {average != null && <span>Average <span className="font-semibold text-foreground">{average}%</span></span>}
    </p>
  );
}

// Scores are private: the server sends them only to the student and admins.
export function MilestoneScores({ milestones }) {
  return (
    <Card title="Milestone scores">
      <ul className="divide-y divide-border">
        {milestones.map(({ level, name, kinds, events }) => (
          <li key={level} className="py-4 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-sm font-semibold">{name}</h3>
              {!events.length && <span className="text-sm text-subtle-foreground">None held yet</span>}
            </div>
            {events.length > 0 && (
              <>
                <div className="mb-3 mt-1">{kinds.map((k) => <Summary key={k.kind} {...k} />)}</div>
                <EventList events={events} />
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function OaScores({ oa }) {
  return (
    <Card title="OA mocks">
      {!oa.held ? <p className="text-sm text-subtle-foreground">None held yet</p> : (
        <>
          <div className="mb-3"><Summary {...oa} /></div>
          <EventList events={oa.events} />
        </>
      )}
    </Card>
  );
}
