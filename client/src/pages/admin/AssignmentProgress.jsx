import { useEffect, useState } from "react";
import { getAssignmentReport } from "../../api/admin.api.js";
import { card, input, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

function AssignmentProgress() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    getAssignmentReport().then(setData).catch((e) => setError(errMsg(e, "Couldn't load assignment progress")));
  }, []);

  const query = q.trim().toLowerCase();
  const students = data?.students.filter((s) => [s.name, s.email, s.group].some((v) => v.toLowerCase().includes(query)));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or group" className={`${input} min-w-56 flex-1`} />
        <p className="text-sm text-muted-foreground">Furthest behind first. Confirmed means seen on LeetCode; the rest is self-reported.</p>
      </div>
      <div className={`${card} p-0 overflow-x-auto`}>
        {!data ? <Empty>{error || "Loading..."}</Empty> : !students.length ? <Empty>No students match.</Empty> : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-subtle-foreground text-left">
              <tr>
                {["Student", "Group", "Solved", "Confirmed", "Asked in OA", ...data.assignments.map((a) => a.title)].map((h) => (
                  <th key={h} className="px-5 py-4 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s._id} className="border-t border-border tabular-nums">
                  <td className="px-5 py-4">
                    <p className="font-medium whitespace-nowrap">{s.name}</p>
                    <p className="text-xs text-subtle-foreground">{s.email}</p>
                  </td>
                  <td className="px-5 whitespace-nowrap">{s.group || "-"}</td>
                  <td className="px-5 whitespace-nowrap font-semibold">{s.all.done} / {s.all.total}</td>
                  <td className="px-5">{s.all.verified}</td>
                  <td className="px-5 whitespace-nowrap">{s.direct.done} / {s.direct.total}</td>
                  {data.assignments.map(({ slug }) => {
                    const { done, total } = s.assignments[slug];
                    return (
                      <td key={slug} className={`px-5 whitespace-nowrap ${done === total ? "text-success font-semibold" : done ? "" : "text-subtle-foreground"}`}>
                        {done}/{total}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default AssignmentProgress;
