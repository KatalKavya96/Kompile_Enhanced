import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Download } from "lucide-react";
import { downloadReport, getReport } from "../../api/admin.api.js";
import { indiaDay } from "../../lib/indiaTime.js";
import { saveFile } from "../../lib/saveFile.js";
import { heldOn, PLACES } from "../../lib/scores.js";
import { card, primary, ghost, errMsg, share } from "./ui.js";
import Empty from "./Empty.jsx";
import Steps from "./Steps.jsx";

const percent = (n) => (n === null ? "-" : `${Math.round(n * 10) / 10}%`);

const FORMATS = [
  { id: "pdf", label: "PDF", about: "Totals only, no student names. Safe to pass on." },
  { id: "xlsx", label: "Excel", about: "Every student with their marks. Keep it private." },
];

function Downloads() {
  const [busy, setBusy] = useState("");
  const download = async (format) => {
    setBusy(format);
    try {
      saveFile(await downloadReport(format), `lcc-dsa-report-${indiaDay(new Date())}.${format}`);
    } catch {
      toast.error("Couldn't make the report. Try again.");
    } finally {
      setBusy("");
    }
  };
  return (
    <section className={`${card} grid gap-6 md:grid-cols-2`} aria-label="Download the report">
      {FORMATS.map(({ id, label, about }) => (
        <div key={id} className="flex flex-col items-start gap-3">
          <button onClick={() => download(id)} disabled={Boolean(busy)} className={`${id === "pdf" ? primary : ghost} inline-flex items-center gap-2`}>
            <Download size={14} /> {busy === id ? "Preparing..." : `Download ${label}`}
          </button>
          <p className="text-sm text-muted-foreground">{about}</p>
        </div>
      ))}
    </section>
  );
}

function Stops({ stops }) {
  return (
    <section className={card} aria-label="Where students stopped">
      <h2 className="text-lg font-bold">Where students stopped</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">Drop-off has the names, so you can follow up.</p>
      <ul className="mt-5">
        {stops.map((s) => (
          <li key={s.id} className="grid gap-x-6 gap-y-1 border-t border-border py-4 text-sm first:border-t-0 md:grid-cols-[13rem_3rem_1fr]">
            <span className="font-medium">{s.label}</span>
            <span className="font-bold tabular-nums md:text-right">{s.count}</span>
            <span className="text-muted-foreground">{s.reasons.map((r) => `${r.label}: ${r.count}`).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const COLUMNS = [
  ["Counted", (e) => e.took],
  ...Object.entries(PLACES).map(([place, label]) => [label, (e) => e[place]]),
  ["No result", (e) => e.none],
  ["New passes", (e) => e.firstPasses ?? "-"],
  ["Average", (e) => percent(e.average)],
  ["Median", (e) => percent(e.median)],
  ["Highest", (e) => percent(e.highest)],
];

function Events({ events }) {
  return (
    <section className={`${card} px-0! pb-3!`} aria-label="Every contest, mock and OA">
      <div className="px-7 max-sm:px-5">
        <h2 className="text-lg font-bold">Every contest, mock and OA</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          The whole batch. A mark from home counts in an OA but not for a milestone. &quot;New passes&quot; are students who passed that milestone for the first time.
        </p>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-subtle-foreground">
            <tr>
              <th className="px-7 py-3 font-medium max-sm:px-5">Name</th>
              {COLUMNS.map(([label]) => <th key={label} className="whitespace-nowrap px-3 py-3 text-right font-medium last:pr-7">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e._id} className="border-t border-border">
                <td className="min-w-44 px-7 py-4 font-medium max-sm:px-5">
                  {e.title}
                  <span className="block text-xs font-normal text-subtle-foreground">{heldOn(e.heldAt)}{!e.resultsFinal && ", results still coming in"}</span>
                </td>
                {COLUMNS.map(([label, read]) => <td key={label} className="px-3 text-right tabular-nums last:pr-7">{read(e)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Spread({ event }) {
  const most = Math.max(...event.bands);
  return (
    <figure>
      <figcaption className="text-sm font-medium">{event.title}</figcaption>
      <div className="mt-7 flex h-24 items-end gap-0.5 border-b border-border">
        {event.bands.map((count, i) => {
          const range = i === 9 ? "90 to 100%" : `${i * 10} to ${i * 10 + 9}%`;
          return (
            <div key={range} tabIndex={0} role="img" aria-label={`${range}: ${count} students`} className="group relative flex h-full flex-1 items-end outline-none">
              <div className="w-full rounded-t bg-brand group-hover:opacity-80 group-focus-visible:opacity-80" style={{ height: `${(count / most) * 100}%` }} />
              <span className="pointer-events-none absolute -top-6 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-popover px-2 py-1 text-xs text-foreground shadow-lg group-hover:block group-focus-visible:block">
                {range}: <b>{count}</b>
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-subtle-foreground"><span>0</span><span>Most in one bar: {most}</span><span>100%</span></div>
    </figure>
  );
}

function BatchReport() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getReport().then(setReport).catch((e) => setError(errMsg(e, "Couldn't load the report")));
  }, []);

  if (!report) return <div className={card}><Empty>{error || "Loading..."}</Empty></div>;
  const { total, joined, verified, steps, stages, stops, events, awards } = report;
  const spread = events.filter((e) => e.average !== null);
  const awarded = awards.filter((a) => a.count);

  return (
    <div className="flex flex-col gap-6">
      <Downloads />
      {stages.length > 0 && <Steps steps={steps} stages={stages} />}
      {stops.length > 0 && <Stops stops={stops} />}
      {events.length > 0
        ? <Events events={events} />
        : <div className={card}><Empty>This fills in once a contest, mock or OA has scores.</Empty></div>}
      {spread.length > 0 && (
        <section className={card} aria-label="How the marks were spread">
          <h2 className="text-lg font-bold">How the marks were spread</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Students in each ten percent. Every chart has its own scale.</p>
          <div className="mt-6 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {spread.map((e) => <Spread key={e._id} event={e} />)}
          </div>
        </section>
      )}
      <section className={card} aria-label="On the site">
        <h2 className="text-lg font-bold">On the site</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          {joined} of {total} students have joined ({share(joined, total)}), and {verified} have verified LeetCode.
          {awarded.length > 0 && ` Awarded so far: ${awarded.map((a) => `${a.name}, ${a.count}`).join("; ")}.`}
        </p>
      </section>
    </div>
  );
}

export default BatchReport;
