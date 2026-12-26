import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Copy } from "lucide-react";
import { getDropOff } from "../../api/admin.api.js";
import Tabs from "../../components/Tabs";
import { batchLabel } from "../../lib/batch.js";
import { dropOffLists, dropOffSteps, stageName } from "../../lib/dropOff.js";
import { PLACES } from "../../lib/scores.js";
import { card, input, ghost, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";
import StudentDetail from "./StudentDetail.jsx";

const share = (count, total) => (total ? `${Math.round((count / total) * 100)}%` : "-");

function Steps({ steps, stages }) {
  const total = steps[0].count;
  const biggest = steps.reduce((max, s) => (s.lost > max.lost ? s : max));
  const outside = stages.filter((s) => s.outside);
  return (
    <section className={card} aria-label="Where the batch drops off">
      <h2 className="text-lg font-bold">
        {biggest.lost ? `Biggest drop: ${biggest.lost} of ${biggest.from} ${biggest.lostText}` : "Nobody has dropped off yet"}
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Percentages are of all {total} students. Attempts from home don&apos;t count.
      </p>
      <ol className="mt-7 flex flex-col gap-5">
        {steps.map((s) => (
          <li key={s.id} className="grid gap-x-6 gap-y-2 md:grid-cols-[13rem_1fr] md:items-center">
            <div className="flex items-baseline justify-between gap-4 text-sm md:block">
              <p className="font-medium">{s.label}</p>
              {s.lost > 0 && <p className="text-xs text-subtle-foreground md:mt-0.5">{s.lost} fewer</p>}
            </div>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="h-5 min-w-0.5 rounded-r bg-brand" style={{ width: `${total ? (s.count / total) * 100 : 0}%` }} />
              </div>
              <p className="w-24 shrink-0 text-right text-sm tabular-nums">
                <span className="font-bold">{s.count}</span> <span className="text-subtle-foreground">{share(s.count, total)}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
      {outside.map((s) => (
        <p key={s.id} className="mt-5 text-xs text-subtle-foreground">
          {s.outside} more sat the {stageName(s)} without passing the step before it, so they aren&apos;t counted there.
        </p>
      ))}
    </section>
  );
}

const COLUMNS = [["expected", "Needed it"], ...["present", "home", "unknown", "absent"].map((place) => [place, PLACES[place]]), ["none", "No result"], ["passed", "Passed"]];

function Attendance({ stages }) {
  return (
    <section className={`${card} px-0! pb-3!`} aria-label="Attendance">
      <div className="px-7 max-sm:px-5">
        <h2 className="text-lg font-bold">Who came each time</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Only students who still needed it. Anyone who had already passed is left out.</p>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-subtle-foreground">
            <tr>
              <th className="px-7 py-3 font-medium max-sm:px-5">Contest or mock</th>
              {COLUMNS.map(([key, label]) => <th key={key} className="whitespace-nowrap px-4 py-3 text-right font-medium last:pr-7">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {stages.flatMap((s) => s.events).map((e) => (
              <tr key={e._id} className="border-t border-border">
                <td className="min-w-44 px-7 py-4 font-medium max-sm:px-5">
                  {e.title}
                  <span className="block text-xs font-normal text-subtle-foreground">
                    {share(e.present + e.unknown, e.expected)} sat it{!e.resultsFinal && ", results still coming in"}
                  </span>
                </td>
                {COLUMNS.map(([key]) => (
                  <td key={key} className="px-4 text-right tabular-nums last:pr-7">{e[key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StudentRow({ student: s, line, detail, onOpen }) {
  const content = (
    <>
      <span className="min-w-0">
        <span className="block font-medium">{s.name || s.email}</span>
        <span className="block break-words text-xs text-subtle-foreground">
          {[s.name && s.email, s.enrollmentNo, s.group, batchLabel(s.graduationYear), !s.userId && "Not joined yet"].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="min-w-0 text-sm">
        <span className="block break-words">{line}</span>
        {detail && <span className="block break-words text-xs text-subtle-foreground">{detail}</span>}
      </span>
    </>
  );
  const layout = "grid w-full gap-x-6 gap-y-2 px-5 py-4 text-left md:grid-cols-2";
  return (
    <li className="border-t border-border first:border-t-0">
      {s.userId
        ? <button onClick={onOpen} className={`${layout} cursor-pointer hover:bg-foreground/[0.03]`}>{content}</button>
        : <div className={layout}>{content}</div>}
    </li>
  );
}

function FollowUp({ lists, onOpen }) {
  const [tab, setTab] = useState(lists[0].id);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const list = lists.find((l) => l.id === tab) ?? lists[0];
  const query = q.trim().toLowerCase();
  const students = list.students.filter((s) =>
    (!filter || list.matches(s, filter)) && [s.name, s.email, s.enrollmentNo, s.group].some((v) => v.toLowerCase().includes(query)));

  const copyEmails = async () => {
    try {
      await navigator.clipboard.writeText(students.map((s) => s.email).join(", "));
      toast.success(`Copied ${students.length} ${students.length === 1 ? "email" : "emails"}`);
    } catch {
      toast.error("Couldn't copy the emails");
    }
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Who to follow up with">
      <h2 className="mt-3 text-lg font-bold">Who to follow up with</h2>
      <Tabs
        label="Where they stopped"
        value={list.id}
        onChange={(id) => { setTab(id); setFilter(""); }}
        tabs={lists.map((l) => ({ id: l.id, label: `${l.label} (${l.students.length})` }))}
      />
      <p className="text-sm text-muted-foreground">{list.about}</p>
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, enrollment no or group" className={`${input} min-w-56 flex-1`} />
        {list.filters.length > 1 && (
          <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)} className={`${input} max-w-full`}>
            <option value="">Everyone ({list.students.length})</option>
            {list.filters.map((f) => <option key={f.id} value={f.id}>{f.label} ({f.count})</option>)}
          </select>
        )}
        <button onClick={copyEmails} disabled={!students.length} className={`${ghost} inline-flex items-center gap-2`}>
          <Copy size={14} /> Copy emails
        </button>
      </div>
      <div className={`${card} p-0`}>
        {!students.length ? <Empty>{list.students.length ? "No students match." : "Nobody here right now."}</Empty> : (
          <ul>
            {students.map((s) => <StudentRow key={s.email} student={s} {...list.describe(s)} onOpen={() => onOpen(s.userId)} />)}
          </ul>
        )}
      </div>
    </section>
  );
}

function DropOff({ onOverviewChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(
    () => getDropOff().then(setData).catch((e) => setError(errMsg(e, "Couldn't load the batch"))),
    [],
  );
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className={card}><Empty>{error || "Loading..."}</Empty></div>;
  const lists = dropOffLists(data);

  return (
    <div className="flex flex-col gap-6">
      {data.stages.length
        ? <><Steps steps={dropOffSteps(data)} stages={data.stages} /><Attendance stages={data.stages} /></>
        : <div className={card}><Empty>This fills in once a milestone contest or mock has scores.</Empty></div>}
      {lists.length > 0 && <FollowUp lists={lists} onOpen={setSelected} />}
      {selected && <StudentDetail id={selected} onClose={() => setSelected(null)} onChanged={() => { load(); onOverviewChanged(); }} />}
    </div>
  );
}

export default DropOff;
