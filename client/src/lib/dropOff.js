import { PLACES } from "./scores.js";

// Turns the drop-off report from the server into the steps and lists the admin
// page shows. The rules for who counts where are on the server.
export const stageName = ({ level, kind }) => `M${level} ${kind}`;

// { id, label, count, from, lost, lostText }, starting with everyone.
export function dropOffSteps({ total, stages }) {
  return [
    { id: "all", label: "All students", count: total, from: total, lost: 0 },
    ...stages.flatMap((s) => [
      { id: `${s.id}:sit`, label: `Sat the ${stageName(s)}`, count: s.sat, from: s.from, lost: s.from - s.sat, lostText: `never sat the ${stageName(s)} in class` },
      { id: `${s.id}:pass`, label: `Passed the ${stageName(s)}`, count: s.passed, from: s.sat, lost: s.sat - s.passed, lostText: `sat the ${stageName(s)} but didn't pass` },
    ]),
  ];
}

const round = (n) => Math.round(n * 100) / 100;
const attemptText = ({ title, percent, attendance }) =>
  `${title}: ${percent === null ? PLACES[attendance] ?? "no result" : `${percent}% (${PLACES[attendance]})`}`;

const REASONS = {
  absent: "Absent",
  home: "Only took it from home",
  none: "No result",
  stopped: "Missed the latest one",
  tried: "Sat the latest one",
};

const countBy = (items, ids) => ids.map((id) => ({ ...id, count: items(id.id) })).filter((f) => f.count);
const byBest = (a, b) => (b.stop.best ?? -1) - (a.stop.best ?? -1) || (a.name || a.email).localeCompare(b.name || b.email);

function stopList(stage, step, students) {
  const name = stageName(stage);
  const inList = students.filter((s) => s.stop?.stage === stage.id && s.stop.step === step).sort(byBest);
  const sit = step === "sit";
  return {
    id: `${stage.id}:${step}`,
    label: sit ? `Didn't sit the ${name}` : `Didn't pass the ${name}`,
    about: sit
      ? `Never sat the ${name} in class. Anyone who took it from home comes first, best score first.`
      : `Sat the ${name} but are still below ${stage.passMark}%. Closest to passing first.`,
    students: inList,
    filters: countBy(
      (id) => inList.filter((s) => s.stop.reason === id).length,
      Object.entries(REASONS).map(([id, label]) => ({ id, label })),
    ),
    matches: (s, id) => s.stop.reason === id,
    describe: ({ stop }) => ({
      line: sit ? REASONS[stop.reason] : `Best is ${stop.best}%, ${round(stage.passMark - stop.best)} short of ${stage.passMark}%`,
      detail: stop.attempts.map(attemptText).join(" · "),
    }),
  };
}

function placeList(id, label, about, students) {
  const inList = students.filter((s) => s[id].length).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const titles = new Map(inList.flatMap((s) => s[id].map((h) => [h.eventId, h.title])));
  const has = (s, eventId) => s[id].some((h) => h.eventId === eventId);
  return {
    id,
    label,
    about,
    students: inList,
    filters: countBy((eventId) => inList.filter((s) => has(s, eventId)).length, [...titles].map(([eventId, title]) => ({ id: eventId, label: title }))),
    matches: has,
    describe: (s) => ({ line: s[id].map((h) => `${h.title}: ${h.score}/${h.maxScore}`).join(" · ") }),
  };
}

// One list for each gap between two steps, then the scores taken from home and
// the ones whose place isn't known, if any.
export function dropOffLists({ stages, students }) {
  const lists = stages.flatMap((s) => [stopList(s, "sit", students), stopList(s, "pass", students)]);
  if (!lists.length && !students.length) return [];
  const home = placeList("home", PLACES.home, "Every score taken from home. For a milestone contest or mock it doesn't count as a pass.", students);
  const unknown = placeList("unknown", PLACES.unknown, "There is a score, but where it was taken isn't recorded.", students);
  return [...lists, home, ...(unknown.students.length ? [unknown] : [])];
}
