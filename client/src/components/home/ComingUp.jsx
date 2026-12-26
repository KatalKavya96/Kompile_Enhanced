import { useEffect, useState } from "react";
import { getAssignments } from "../../api/assignments.api";
import { inSection, tally } from "../../lib/assignments";
import { contestLine, contestName } from "../../lib/contests";
import { nearestFirst } from "../../lib/home";
import { JUSPAY_PATH, OA_STARTS, driveIsOver } from "../../lib/juspay";
import EventCard from "./EventCard";

function juspayEvent(solved) {
  const action = !solved?.done ? "Start solving" : solved.done === solved.total ? "Revise" : "Continue";
  return {
    tone: "gold",
    title: "Juspay OA",
    detail: solved ? `${solved.done} of ${solved.total} problems solved` : "Practise the problem sets",
    heldAt: OA_STARTS,
    hasStartTime: true,
    action,
    to: JUSPAY_PATH,
  };
}

const contestEvent = (contest) => ({
  ...contest,
  tone: "newton",
  title: contest.heldAt ? contestName(contest) : `Next ${contestName(contest)}`,
  detail: contestLine(contest),
  action: "Prepare",
  to: "/workspace/assignments",
});

// The Juspay OA until its day is over, and the student's own next contest. Two
// large cards would compete, so only the nearest is; none is while `quiet`. A
// new `version` counts the solved problems again.
export default function ComingUp({ contest, quiet, version }) {
  const over = driveIsOver();
  const [solved, setSolved] = useState(null);

  useEffect(() => {
    if (over) return undefined;
    let active = true;
    // The card does its job without the count, so a failure stays quiet.
    getAssignments()
      .then(({ assignments }) => { if (active) setSolved(tally(inSection(assignments, "juspay-oa"))); })
      .catch(() => {});
    return () => { active = false; };
  }, [over, version]);

  const events = nearestFirst([...(over ? [] : [juspayEvent(solved)]), ...(contest ? [contestEvent(contest)] : [])]);
  if (!events.length) return null;
  return (
    <section aria-label="Coming up" className="flex flex-col gap-3">
      {events.map((event, i) => <EventCard key={event.tone} event={event} large={i === 0 && !quiet && Boolean(event.heldAt)} />)}
    </section>
  );
}
