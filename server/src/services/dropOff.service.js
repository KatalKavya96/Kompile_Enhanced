import { counts } from "../config/attendance.js";
import { EventScore, HeldScore, MilestoneAward, MilestoneEvent } from "../models/milestone.models.js";
import { RosterEntry } from "../models/roster.models.js";
import { User } from "../models/user.models.js";
import { getMilestoneLevels } from "./milestone.service.js";
import { scorePercent } from "./heldScore.service.js";

// Null without a result. One from before attendance was recorded has none.
export const placeOf = (result) => (result ? result.attendance ?? "unknown" : null);

const best = (attempts) => attempts.reduce((max, a) => (max === null || a.percent > max ? a.percent : max), null);

// Follows the batch through every contest and mock a milestone asks for, in
// order. Pure, so the rules are unit-tested.
//
//   levels:   the milestone levels, lowest first
//   events:   [{ _id, level, kind, title, heldAt, resultsFinal }], oldest first,
//             only those with at least one result
//   students: [{ key, awarded: Set of levels, results: Map of event id to
//             { percent, attendance } }]
//
// Each stage has the students who got that far (`from`), who sat it (`sat`) and who passed it (`passed`). A student is counted in a stage only
// after passing the one before, so the numbers never go up. `stops` says where
// each student is now: { stage, step: "sit" | "pass", reason, best, attempts },
// or no entry for someone who has passed everything held so far. An attempt from
// home never counts, as sitting or as passing.
//
//   sit:  "home"     only took it from home, which doesn't count
//         "absent"   marked absent and never came
//         "none"     no result at all
//   pass: "stopped"  missed the latest one after not passing
//         "tried"    sat the latest one and is still below the pass mark
export function followBatch({ levels, events, students }) {
  const stages = [];
  const stops = new Map();
  let group = students;

  for (const { level, criteria } of levels) {
    for (const { type, eventKind: kind, minPercent } of criteria) {
      const held = events.filter((e) => e.level === level && e.kind === kind);
      if (type !== "event_score" || !held.length) continue;

      const stage = {
        id: `${level}:${kind}`, level, kind, passMark: minPercent,
        from: group.length, sat: 0, passed: 0,
        // Sat it although they hadn't passed the stage before.
        outside: 0,
        events: held.map(({ _id, title, heldAt, resultsFinal }) =>
          ({ _id, title, heldAt, resultsFinal, expected: 0, present: 0, home: 0, unknown: 0, absent: 0, none: 0, passed: 0 })),
      };
      const inGroup = new Set(group);
      const passers = [];

      for (const student of students) {
        const attempts = held.map((e) => {
          const result = student.results.get(String(e._id));
          return { title: e.title, kind, percent: result && result.attendance !== "absent" ? result.percent : null, attendance: placeOf(result) };
        });
        const sat = attempts.filter((a) => a.attendance && counts(a));
        if (!inGroup.has(student)) {
          if (sat.length) stage.outside += 1;
          continue;
        }

        // Someone who has already passed doesn't need the next one, so it
        // isn't held against them.
        for (const [i, attempt] of attempts.entries()) {
          const row = stage.events[i];
          row.expected += 1;
          row[attempt.attendance ?? "none"] += 1;
          if (sat.includes(attempt) && attempt.percent >= minPercent) {
            row.passed += 1;
            break;
          }
        }

        const highest = best(sat);
        const passed = student.awarded.has(level) || (highest !== null && highest >= minPercent);
        if (sat.length || passed) stage.sat += 1;
        if (passed) {
          stage.passed += 1;
          passers.push(student);
        } else if (sat.length) {
          const reason = sat.includes(attempts.at(-1)) ? "tried" : "stopped";
          stops.set(student.key, { stage: stage.id, step: "pass", reason, best: highest, attempts });
        } else {
          const home = attempts.filter((a) => a.attendance === "home");
          const reason = home.length ? "home" : attempts.some((a) => a.attendance === "absent") ? "absent" : "none";
          stops.set(student.key, { stage: stage.id, step: "sit", reason, best: best(home), attempts });
        }
      }
      stages.push(stage);
      group = passers;
    }
  }
  return { total: students.length, stages, stops };
}

export const stageName = ({ level, kind }) => `M${level} ${kind}`;

// { id, label, count, from, lost, lostText }, starting with everyone. When the
// stages before one are left out, it starts with those who had passed them.
export function stepsOf({ total, stages }) {
  return [
    { id: "all", label: "All students", count: total, from: total, lost: 0 },
    ...stages.flatMap((s, i) => [
      ...(s.from !== (i ? stages[i - 1].passed : total) ? [{ id: `${s.id}:from`, label: `Reached the ${stageName(s)}`, count: s.from, from: s.from, lost: 0 }] : []),
      { id: `${s.id}:sit`, label: `Sat the ${stageName(s)}`, count: s.sat, from: s.from, lost: s.from - s.sat, lostText: `never sat the ${stageName(s)} in class` },
      { id: `${s.id}:pass`, label: `Passed the ${stageName(s)}`, count: s.passed, from: s.sat, lost: s.sat - s.passed, lostText: `sat the ${stageName(s)} but didn't pass` },
    ]),
  ];
}

// Everyone on the student list, plus anyone else with a result. Most haven't
// signed in yet, so their results come from the held scores.
export async function loadBatch() {
  const [levels, allEvents, scores, held, roster] = await Promise.all([
    getMilestoneLevels(),
    MilestoneEvent.find().select("level kind title heldAt maxScore resultsFinal").sort({ heldAt: 1, createdAt: 1 }).lean(),
    EventScore.find().select("eventId userId score percent attendance").lean(),
    HeldScore.find().select("eventId email score attendance").lean(),
    RosterEntry.find().select("email fullname enrollmentNo group graduationYear").lean(),
  ]);
  const users = await User.find({
    $or: [{ email: { $in: roster.map((r) => r.email) } }, { _id: { $in: scores.map((s) => s.userId) } }],
  }).select("email username fullname education.graduationYear connectedPlatforms").lean();
  const awards = await MilestoneAward.find({ userId: { $in: users.map((u) => u._id) } }).select("userId level").lean();

  // MongoDB sorts a missing date first; an unconfirmed one belongs last.
  allEvents.sort((a, b) => !a.heldAt - !b.heldAt);
  const eventOf = new Map(allEvents.map((e) => [String(e._id), e]));
  const emailOf = new Map(users.map((u) => [String(u._id), u.email]));

  const people = new Map();
  const person = (email) => {
    if (!people.has(email)) {
      people.set(email, { key: email, email, userId: null, leetcode: null, name: "", enrollmentNo: "", group: "", graduationYear: null, awarded: new Set(), results: new Map() });
    }
    return people.get(email);
  };
  for (const { email, fullname, enrollmentNo, group, graduationYear } of roster) {
    Object.assign(person(email), { name: fullname || "", enrollmentNo: enrollmentNo || "", group: group || "", graduationYear });
  }
  for (const u of users) {
    const p = person(u.email);
    p.userId = u._id;
    p.leetcode = u.connectedPlatforms?.find((c) => c.platform === "leetcode") ?? null;
    p.name = u.fullname || p.name || u.username;
    p.graduationYear = u.education?.graduationYear ?? p.graduationYear;
  }
  for (const { userId, level } of awards) person(emailOf.get(String(userId))).awarded.add(level);

  const withResults = new Set();
  const addResult = (email, { eventId, score, percent, attendance }) => {
    const id = String(eventId);
    const event = eventOf.get(id);
    if (!event || !email) return;
    withResults.add(id);
    person(email).results.set(id, { score, percent: percent ?? scorePercent(score, event.maxScore), attendance });
  };
  // A score already on the account is newer than a held one, so it goes last.
  for (const h of held) addResult(h.email, h);
  for (const s of scores) addResult(emailOf.get(String(s.userId)), s);

  const events = allEvents.filter((e) => withResults.has(String(e._id)));
  const students = [...people.values()];
  return { levels, events, students, ...followBatch({ levels, events, students }) };
}

export async function batchDropOff() {
  const { events, students, total, stages, stops } = await loadBatch();
  const rows = students.flatMap(({ email, userId, name, enrollmentNo, group, graduationYear, results }) => {
    // Every kind, OA mocks included, whatever the student has passed since.
    const taken = (place) => events.flatMap((e) => {
      const result = results.get(String(e._id));
      return placeOf(result) === place ? [{ eventId: e._id, title: e.title, score: result.score, maxScore: e.maxScore }] : [];
    });
    const home = taken("home");
    const unknown = taken("unknown");
    const stop = stops.get(email) ?? null;
    return stop || home.length || unknown.length ? [{ email, userId, name, enrollmentNo, group, graduationYear, stop, home, unknown }] : [];
  });
  return { total, joined: students.filter((s) => s.userId).length, steps: stepsOf({ total, stages }), stages, students: rows };
}
