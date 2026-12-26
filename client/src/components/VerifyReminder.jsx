import { useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ShieldAlert, X } from "lucide-react";
import { UserContext } from "../context/UserContext.jsx";
import { onOpenVerify } from "../lib/openVerify";
import { isVerified, needsVerification } from "../lib/verification";
import LeetcodeVerifyCard from "./Profile/LeetcodeVerifyCard.jsx";
import "./Profile/verify.css";

const SHRUNK_KEY = "verify-reminder-shrunk";
const DONE_MS = 7_000;
const ACTION =
  "mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-[#a81a29] hover:bg-white/90";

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

// Stays loaded after it is closed, so a check that is running keeps running.
function VerifyDialog({ open, onClose, handle }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (open) dialog.current.showModal();
    else dialog.current.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
      aria-label="Verify your LeetCode account"
      className="verify-dialog m-auto w-[36rem] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-0 shadow-2xl"
    >
      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute right-2 top-2 flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
      >
        <X size={18} aria-hidden="true" />
      </button>
      <LeetcodeVerifyCard handle={handle} className="p-6 max-sm:p-5" />
    </dialog>
  );
}

// Says that it worked. It waits until the student is looking at this tab; until
// then the tab's name tells them.
function VerifiedMessage({ handle, onDone }) {
  const [seen, setSeen] = useState(!document.hidden);

  useEffect(() => {
    if (seen) return;
    const title = document.title;
    document.title = "✓ LeetCode verified";
    const onReturn = () => { if (!document.hidden) setSeen(true); };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      document.title = title;
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [seen]);

  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(onDone, DONE_MS);
    return () => clearTimeout(timer);
  }, [seen, onDone]);

  if (!seen) return null;
  return (
    <div
      role="status"
      className="verify-done above-bottom-bar fixed right-4 z-50 flex w-[22rem] max-w-[calc(100vw-2rem)] items-center gap-4 rounded-xl border border-border bg-popover p-5 text-foreground shadow-2xl sm:right-6"
    >
      <svg viewBox="0 0 40 40" className="size-11 shrink-0" aria-hidden="true">
        <circle cx="20" cy="20" r="20" />
        <path d="M12 20.5l5.5 5.5L28.5 15" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="min-w-0">
        <p className="font-semibold">LeetCode verified</p>
        <p className="mt-0.5 break-words text-sm text-muted-foreground">
          {handle} is yours. Your problems now count towards your rank and milestones.
        </p>
      </div>
    </div>
  );
}

// Floats over every page until a student verifies their LeetCode account. It
// can be shrunk but not closed, because milestones need a verified account. The
// home page has its own card for it, so there only the dialog is used.
export default function VerifyReminder() {
  const { user } = useContext(UserContext);
  const onHome = /^\/workspace\/?$/.test(useLocation().pathname);
  const [shrunk, setShrunk] = useState(readShrunk);
  const [dialog, setDialog] = useState("unused"); // then "open" or "closed"
  const [done, setDone] = useState(false);
  const needed = needsVerification(user);
  const [wasNeeded, setWasNeeded] = useState(needed);

  if (needed !== wasNeeded) {
    setWasNeeded(needed);
    setDialog("unused");
    setDone(!needed && isVerified(user)); // signing out ends it too
  }

  useEffect(() => onOpenVerify(() => setDialog("open")), []);

  const handle = user.platform_data?.leetcode?.username;
  if (done) return <VerifiedMessage handle={handle} onDone={() => setDone(false)} />;
  if (!needed) return null;

  const resize = (next) => {
    setShrunk(next);
    saveShrunk(next);
  };

  return (
    <>
      {/* Room to scroll the end of the page clear of the message. */}
      {!onHome && <div aria-hidden="true" className={shrunk ? "h-16" : "h-60"} />}
      {onHome ? null : shrunk ? (
        <button
          onClick={() => resize(false)}
          className="verify-notice above-bottom-bar fixed right-4 z-40 flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold shadow-2xl sm:right-6"
        >
          <ShieldAlert size={18} aria-hidden="true" />
          Verify LeetCode
        </button>
      ) : (
        <aside
          aria-label="Verify your LeetCode account"
          className="verify-notice above-bottom-bar fixed right-4 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl p-5 shadow-2xl sm:right-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 shrink-0" size={20} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Your LeetCode account isn't verified</p>
              <p className="mt-1 text-sm text-white/90">
                Until you verify it, you can't earn a milestone and your problems don't count towards your rank.
              </p>
            </div>
            <button
              onClick={() => resize(true)}
              aria-label="Shrink this message"
              title="Shrink"
              className="-mr-3 -mt-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/90 hover:text-white"
            >
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          </div>
          {handle ? (
            <button onClick={() => setDialog("open")} className={ACTION}>Verify now</button>
          ) : (
            <Link to="/user_data" className={ACTION}>Add your LeetCode username</Link>
          )}
        </aside>
      )}
      {dialog !== "unused" && (
        <VerifyDialog open={dialog === "open"} onClose={() => setDialog("closed")} handle={handle} />
      )}
    </>
  );
}
