import { useContext, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import { getMyHome } from "../../api/milestones.api";
import TodayCard from "../../components/assignments/TodayCard";
import ComingUp from "../../components/home/ComingUp";
import Notice from "../../components/home/Notice";
import Standing from "../../components/home/Standing";
import VerifyCard from "../../components/home/VerifyCard";
import { UserContext } from "../../context/UserContext";
import { headline } from "../../lib/home";
import { setNextMilestone } from "../../lib/nextMilestone";
import { needsVerification } from "../../lib/verification";

// Answers what to do now, how close the next milestone is and where the student
// stands. Anything else belongs on another page.
export default function WorkspaceHome() {
  const { user } = useContext(UserContext);
  const [home, setHome] = useState(null);
  const [failed, setFailed] = useState(false);
  const [solvedVersion, setSolvedVersion] = useState(0);
  const unverified = needsVerification(user);
  const userId = user.id;

  // Verifying changes every number here, so it loads them again.
  useEffect(() => {
    let active = true;
    getMyHome()
      .then((data) => {
        if (!active) return;
        setHome(data);
        setFailed(false);
        setNextMilestone(userId, data.progress);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, unverified]);

  const firstName = user.fullname?.split(" ")[0];
  const greeting = firstName ? `Hi, ${firstName}` : "Home";

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {!failed && <p className="text-sm text-muted-foreground">{greeting}</p>}
          <h1 className="mt-1.5 min-h-9 text-balance break-words text-3xl font-extrabold tracking-tight max-sm:min-h-8 max-sm:text-2xl">
            {home ? headline(home, unverified) : failed ? greeting : <span className="sr-only">Home</span>}
          </h1>
        </div>
        <Link to="/workspace/calendar" className="flex items-center gap-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <CalendarDays className="size-4" aria-hidden="true" />
          Contest calendar
        </Link>
      </header>
      <Notice />
      {unverified && <VerifyCard />}
      <ComingUp contest={home?.contest} quiet={unverified} version={solvedVersion} />
      <div className={`grid gap-6 ${failed && !home ? "" : "lg:grid-cols-[5fr_7fr]"}`}>
        {home && <Standing home={home} unverified={unverified} />}
        {!home && !failed && <div role="status" aria-label="Loading your progress" className="panel h-72 animate-pulse" />}
        <TodayCard onChange={() => setSolvedVersion((v) => v + 1)} />
      </div>
    </div>
  );
}
