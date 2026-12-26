import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { getOverview } from "../../api/admin.api.js";
import PageHeader from "../../components/PageHeader";
import Tabs from "../../components/Tabs";
import ReviewQueue from "./ReviewQueue.jsx";
import ContestDates from "./ContestDates.jsx";
import NewtonScores from "./NewtonScores.jsx";
import Students from "./Students.jsx";
import BatchReport from "./BatchReport.jsx";
import DropOff from "./DropOff.jsx";
import NeedsHelp from "./NeedsHelp.jsx";
import AssignmentProgress from "./AssignmentProgress.jsx";
import Announcements from "./Announcements.jsx";
import AuditLog from "./AuditLog.jsx";
import Setup from "./Setup.jsx";
import { card } from "./ui.js";

const TABS = [
  { id: "reviews", label: "Reviews" },
  { id: "report", label: "Report" },
  { id: "dates", label: "Contest dates" },
  { id: "scores", label: "Newton scores" },
  { id: "students", label: "Students" },
  { id: "dropoff", label: "Drop-off" },
  { id: "help", label: "Needs help" },
  { id: "assignments", label: "Assignments" },
  { id: "announcements", label: "Announcements" },
  { id: "audit", label: "Audit log" },
  { id: "setup", label: "Setup" },
];

function Stat({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-xl font-bold tracking-tight">{value ?? "-"}</p>
    </div>
  );
}

function AdminConsole() {
  // Google sends the admin back here in the middle of a marks sync.
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.has("sheetState") ? "scores" : "reviews");
  const [overview, setOverview] = useState(null);
  const loadOverview = useCallback(() => getOverview().then(setOverview).catch(() => {}), []);
  useEffect(() => { loadOverview(); }, [loadOverview]);

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Admin" />
      <div className={`${card} grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-3`}>
        <Stat label="Students" value={overview?.students} />
        <Stat label="Not joined yet" value={overview?.notJoined} />
        <Stat label="Onboarded" value={overview?.onboarded} />
        <Stat label="LeetCode verified" value={overview?.verified} />
        <Stat label="Waiting for review" value={overview?.pendingReviews} />
        <Stat
          label="Awards"
          value={overview?.awardsByLevel?.length ? overview.awardsByLevel.map((a) => `M${a.level}: ${a.count}`).join(" · ") : 0}
        />
      </div>
      <Tabs
        label="Admin sections"
        value={tab}
        onChange={setTab}
        tabs={TABS.map((t) => (t.id === "reviews" && overview?.pendingReviews ? { ...t, label: `${t.label} (${overview.pendingReviews})` } : t))}
      />
      {tab === "reviews" && <ReviewQueue onChanged={loadOverview} />}
      {tab === "report" && <BatchReport />}
      {tab === "dates" && <ContestDates />}
      {tab === "scores" && <NewtonScores />}
      {tab === "students" && <Students onOverviewChanged={loadOverview} />}
      {tab === "dropoff" && <DropOff onOverviewChanged={loadOverview} />}
      {tab === "help" && <NeedsHelp onOverviewChanged={loadOverview} />}
      {tab === "assignments" && <AssignmentProgress />}
      {tab === "announcements" && <Announcements />}
      {tab === "audit" && <AuditLog />}
      {tab === "setup" && <Setup />}
    </div>
  );
}

export default AdminConsole;
