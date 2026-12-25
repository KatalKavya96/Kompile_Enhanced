import { useContext, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ShieldAlert } from "lucide-react";
import { UserContext } from "../context/UserContext.jsx";

const STEPS_PAGE = "/workspace/milestones"; // opens with the verification steps
const SHRUNK_KEY = "verify-reminder-shrunk";

// Kept for this visit only, so the full message is back the next time.
function readShrunk() {
  try {
    return sessionStorage.getItem(SHRUNK_KEY) === "yes";
  } catch {
    return false; // Storage is blocked.
  }
}
function saveShrunk(shrunk) {
  try {
    sessionStorage.setItem(SHRUNK_KEY, shrunk ? "yes" : "no");
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

// Floats over every page until a student verifies their LeetCode account. It
// can be shrunk but not closed, because milestones need a verified account.
export default function VerifyReminder() {
  const { user } = useContext(UserContext);
  const { pathname } = useLocation();
  const [shrunk, setShrunk] = useState(readShrunk);

  const isStudent = user.email && user.role !== "admin" && user.onboardingComplete;
  const onStepsPage = pathname.replace(/\/+$/, "") === STEPS_PAGE;
  if (!isStudent || user.platform_data.leetcode?.isVerified || onStepsPage) return null;

  const resize = (next) => {
    setShrunk(next);
    saveShrunk(next);
  };

  return (
    <>
      {/* Room to scroll the end of the page clear of the message. */}
      <div aria-hidden="true" className={shrunk ? "h-16" : "h-60"} />
      {shrunk ? (
        <button
          onClick={() => resize(false)}
          className="fixed bottom-4 right-4 z-40 flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-2xl hover:bg-primary-hover sm:bottom-6 sm:right-6"
        >
          <ShieldAlert size={18} aria-hidden="true" />
          Verify LeetCode
        </button>
      ) : (
        <aside
          aria-label="Verify your LeetCode account"
          className="fixed bottom-4 right-4 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-5 text-foreground shadow-2xl sm:bottom-6 sm:right-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 shrink-0 text-warning" size={20} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Verify your LeetCode account</p>
              <p className="mt-1 text-sm text-muted-foreground">
                You can't earn a milestone until you do. It takes a few minutes.
              </p>
            </div>
            <button
              onClick={() => resize(true)}
              aria-label="Shrink this message"
              title="Shrink"
              className="-mr-3 -mt-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          </div>
          <Link
            to={STEPS_PAGE}
            className="mt-4 flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Verify now
          </Link>
        </aside>
      )}
    </>
  );
}
