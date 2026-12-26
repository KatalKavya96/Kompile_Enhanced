// Turns the rows of the marks sheet into scores for the site's contests, mocks
// and OAs. Anything unclear is reported and left out, never guessed.
import { normalizeEnrollmentNo } from "../utils/enrollment.js";

const clean = (cell) => String(cell ?? "").replace(/\s+/g, " ").trim();
const ENROLLMENT = /^enroll?ment (no\.?|number)$/i;
// "M1 C1 Score (/100)", "M2 AI Mock Score (Rating)", "OA1 Score (/60)"
const SCORE = /^(.+?) score\b/i;
const MAX = /\(\s*\/\s*(\d+(?:\.\d+)?)\s*\)/;

// Which contest, mock or OA a column's name stands for, or null.
function namedBy(label) {
  const milestone = /^m(\d+) (?:(c|contest)|(?:ai )?mocks?) ?(\d+)?$/i.exec(label);
  if (milestone) return { level: Number(milestone[1]), kind: milestone[2] ? "contest" : "mock", number: Number(milestone[3] ?? 1) };
  const oa = /^(?:juspay )?(?:mock )?oa ?(\d+)$/i.exec(label);
  return oa && { level: null, kind: "oa", number: Number(oa[1]) };
}

// The number in "M1 contest 2" or "Mock OA 3". A title without one, such as
// "M2 AI mock", is the first of its kind.
const numberIn = (title) => Number(title.match(/\b\d+\b/g)?.at(-1) ?? 1);

function findEvent(header, label, events) {
  const wanted = namedBy(label);
  if (!wanted) return { reason: "The site doesn't know which contest this column is for." };
  const found = events.filter((e) => e.kind === wanted.kind && (e.level ?? null) === wanted.level && numberIn(e.title) === wanted.number);
  if (!found.length) return { reason: "No contest on the site matches this column. Create it below with the same number in its title, then sync again." };
  if (found.length > 1) return { reason: `More than one contest matches: ${found.map((e) => e.title).join(", ")}. Give each its own number in the title.` };
  const max = MAX.exec(header)?.[1];
  if (max && Number(max) !== found[0].maxScore) return { reason: `The sheet says out of ${max}, but ${found[0].title} is out of ${found[0].maxScore} on the site.` };
  return { event: found[0] };
}

const PLACES = { present: "present", class: "present", home: "home", absent: "absent" };
const UNCLEAR = ["", "na", "n/a", "not marked", "not on sheet"];

// One cell pair as { score, attendance }, null for no result, or { problem }.
function readResult({ mark, place, hasPlaces, event }) {
  const word = place.toLowerCase();
  const known = Object.hasOwn(PLACES, word) ? PLACES[word] : null;
  if (hasPlaces && !known && !UNCLEAR.includes(word)) return { problem: `attendance says "${place.slice(0, 40)}"` };
  if (mark === "") {
    if (known === "absent") return { score: 0, attendance: "absent" };
    return known ? { problem: `marked ${place}, but there is no mark` } : null;
  }
  const score = Number(mark);
  if (!Number.isFinite(score) || score < 0) return { problem: `"${mark.slice(0, 40)}" isn't a mark` };
  if (score > event.maxScore) return { problem: `${mark} is more than ${event.maxScore}` };
  // A mock can't be taken from home, so the sheet has no attendance for it.
  if (!hasPlaces) return event.kind === "mock" ? { score, attendance: "present" } : { score };
  // Marks next to "Absent" were scored at home.
  if (known === "absent") return { score, attendance: score ? "home" : "absent" };
  if (known) return { score, attendance: known };
  return score ? { score, attendance: "na" } : null; // a 0 nobody vouches for is an empty cell
}

// [{ label, event, rows, problems }] for each score column the site knows, or
// { label, reason } for one it can't use. Null when there are no enrollment numbers.
export function readScoreColumns(values, events) {
  const headers = (values[0] ?? []).map(clean);
  const idAt = headers.findIndex((h) => ENROLLMENT.test(h));
  if (idAt < 0) return null;

  const students = values.slice(1)
    .map((cells, i) => ({ cells, line: i + 2, enrollmentNo: normalizeEnrollmentNo(clean(cells[idAt])) }))
    .filter(({ cells }) => cells.some((c) => clean(c)));
  const times = Map.groupBy(students, (s) => s.enrollmentNo);

  const used = new Set();
  return headers.flatMap((header, at) => {
    const label = SCORE.exec(header)?.[1];
    if (!label) return [];
    const { event, reason } = findEvent(header, label, events);
    if (!event) return [{ label, reason }];
    if (used.has(event)) return [{ label, reason: `Another column is already used for ${event.title}.` }];
    used.add(event);

    const placeAt = headers.findIndex((h) => h.toLowerCase() === `${label} attendance`.toLowerCase());
    const [rows, problems] = [[], []];
    for (const { cells, line, enrollmentNo } of students) {
      const result = readResult({ mark: clean(cells[at]), place: clean(cells[placeAt]), hasPlaces: placeAt >= 0, event });
      if (!result) continue;
      const problem = !enrollmentNo ? "no enrollment number"
        : times.get(enrollmentNo).length > 1 ? `${enrollmentNo} is in the sheet more than once`
        : result.problem;
      if (problem) problems.push({ line, problem });
      else rows.push({ enrollmentNo, ...result });
    }
    return [{ label, event, rows, problems }];
  });
}
