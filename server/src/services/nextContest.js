import { indiaDay } from "./revision.js";

// The contest or mock a student should prepare for: the nearest one they still
// have to pass, from today on. Milestones are sat in order, and other missing
// requirements don't hold a student back: with the M1 contest passed but too few
// questions solved, the next contest is M2's. A date stays all through its day in
// India. Without a date yet, heldAt is null. Null when no contest is left to pass.
// Pure, so the rule is unit-tested.
//
//   levels: from evaluateMilestones
//   events: [{ level, kind, heldAt, hasStartTime }]
export function nextContest(levels, events, now = new Date()) {
  for (const { level, awarded, criteria } of levels) {
    const wanted = awarded ? [] : criteria.filter((t) => t.type === "event_score" && !t.met);
    if (!wanted.length) continue;
    const [soonest] = events
      .filter((e) => e.level === level && e.heldAt && indiaDay(e.heldAt) >= indiaDay(now) && wanted.some((t) => t.eventKind === e.kind))
      .sort((a, b) => a.heldAt - b.heldAt);
    const { label, eventKind: kind, target: passMark } = soonest ? wanted.find((t) => t.eventKind === soonest.kind) : wanted[0];
    return { level, kind, label, passMark, heldAt: soonest?.heldAt ?? null, hasStartTime: Boolean(soonest?.hasStartTime) };
  }
  return null;
}

// The same tasks, with the marks still needed in each contest or mock the
// student has a score in. Left out when attempts had different maximum marks,
// because a percentage is then the only fair measure.
export function withMarksLeft({ next, tasks, ...rest }, events) {
  return {
    ...rest,
    next,
    tasks: tasks.map((task) => {
      if (task.type !== "event_score" || task.met || task.current == null) return task;
      const sizes = new Set(events.filter((e) => e.level === next.level && e.kind === task.eventKind).map((e) => e.maxScore));
      if (sizes.size !== 1) return task;
      const [max] = sizes;
      // The tiny step back keeps a rounding error from adding a mark.
      return { ...task, marksLeft: Math.ceil(((task.target - task.current) / 100) * max - 1e-6) };
    }),
  };
}
