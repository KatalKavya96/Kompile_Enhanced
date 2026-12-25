import { useEffect, useState, useCallback } from "react";
import { getOverview } from "../../api/admin.api.js";
import ReviewQueue from "./ReviewQueue.jsx";
import NewtonScores from "./NewtonScores.jsx";
import Students from "./Students.jsx";
import AuditLog from "./AuditLog.jsx";
import Setup from "./Setup.jsx";
import { card, primary, ghost } from "./ui.js";

const TABS = [
  { id: "reviews", label: "Reviews" },
  { id: "scores", label: "Newton scores" },
  { id: "students", label: "Students" },
  { id: "audit", label: "Audit log" },
  { id: "setup", label: "Setup" },
];

function Stat({ label, value }) {
  return (
    <div className={`${card} py-4`}>
      <p className="text-xs uppercase tracking-wide text-subtle-foreground">{label}</p>
      <p className="text-2xl font-bold mt-1">{value ?? "-"}</p>
    </div>
  );
}

function AdminConsole() {
  const [tab, setTab] = useState("reviews");
  const [overview, setOverview] = useState(null);
  const loadOverview = useCallback(() => getOverview().then(setOverview).catch(() => {}), []);
  useEffect(() => { loadOverview(); }, [loadOverview]);

  return (
    <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 flex flex-col gap-4 text-foreground">
      <h1 className="text-2xl font-extrabold tracking-tight">Admin console</h1>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Students" value={overview?.students} />
        <Stat label="Not joined yet" value={overview?.notJoined} />
        <Stat label="Onboarded" value={overview?.onboarded} />
        <Stat label="LeetCode verified" value={overview?.verified} />
        <Stat label="Waiting for review" value={overview?.pendingReviews} />
        <Stat
          label="Awards"
          value={overview?.awardsByLevel?.length ? overview.awardsByLevel.map((a) => `M${a.level}: ${a.count}`).join("  ") : 0}
        />
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={tab === t.id ? primary : ghost}>
            {t.label}
            {t.id === "reviews" && overview?.pendingReviews ? ` (${overview.pendingReviews})` : ""}
          </button>
        ))}
      </nav>
      {tab === "reviews" && <ReviewQueue onChanged={loadOverview} />}
      {tab === "scores" && <NewtonScores />}
      {tab === "students" && <Students onRosterChanged={loadOverview} />}
      {tab === "audit" && <AuditLog />}
      {tab === "setup" && <Setup />}
    </div>
  );
}

export default AdminConsole;
