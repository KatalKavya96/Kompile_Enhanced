import { useContext, useEffect, useState } from "react";
import { X } from "lucide-react";
import { UserContext } from "../../context/UserContext.jsx";
import { LINKEDIN_URL, SHOW_AFTER_MS, STAY_MS, isBarDue, markFollowed, markShown } from "../../lib/linkedin";
import { needsVerification } from "../../lib/verification";
import "./linkedInBar.css";

// Dots joined by lines, like people in a network: [x, y] on a 130 x 72 canvas.
const PEOPLE = [[10, 50], [36, 20], [62, 50], [92, 18], [118, 46]];
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [1, 3], [2, 4]];

// Slides in now and then to ask people to follow LCC on LinkedIn. The Verify
// LeetCode reminder matters more, so the bar waits until that is done.
export default function LinkedInBar() {
  const { user } = useContext(UserContext);
  const [phase, setPhase] = useState("waiting"); // then "shown", "leaving", "gone"
  const [held, setHeld] = useState(false); // under the pointer or focused
  const userId = user.id;
  const allowed = Boolean(userId) && !needsVerification(user);

  useEffect(() => {
    if (phase !== "waiting" || !allowed || !isBarDue(userId)) return;
    const timer = setTimeout(() => {
      markShown(userId);
      setPhase("shown");
    }, SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase, allowed, userId]);

  useEffect(() => {
    if (phase !== "shown" || held) return;
    const timer = setTimeout(() => setPhase("leaving"), STAY_MS);
    return () => clearTimeout(timer);
  }, [phase, held]);

  if (!allowed || phase === "waiting" || phase === "gone") return null;

  return (
    <aside
      aria-label="Follow LCC on LinkedIn"
      className="li-bar fixed inset-x-4 bottom-4 z-40 mx-auto max-w-xl text-white sm:bottom-6"
      data-leaving={phase === "leaving"}
      onAnimationEnd={(event) => {
        if (phase === "leaving" && event.target === event.currentTarget) setPhase("gone");
      }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="li-shadow" aria-hidden="true" />
      <span className="li-ripple" aria-hidden="true" />
      <span className="li-ripple li-ripple-late" aria-hidden="true" />

      <div className="li-window">
        <div className="li-body flex min-h-18 items-center gap-3 pl-18 pr-1 max-sm:gap-1 max-sm:pl-16">
          <svg className="li-network max-sm:hidden" viewBox="0 0 130 72" aria-hidden="true">
            {LINKS.map(([a, b]) => (
              <line key={`${a}-${b}`} x1={PEOPLE[a][0]} y1={PEOPLE[a][1]} x2={PEOPLE[b][0]} y2={PEOPLE[b][1]} />
            ))}
            {PEOPLE.map(([x, y], i) => (
              <circle key={x} cx={x} cy={y} r="4" style={{ animationDelay: `${1.1 + i * 0.25}s` }} />
            ))}
          </svg>
          <div className="relative min-w-0 flex-1 py-3">
            <p className="li-rise font-semibold leading-snug">Follow LCC on LinkedIn</p>
            <p className="li-rise li-rise-late text-sm leading-snug text-white/90 max-sm:hidden">
              See LCC's posts in your feed.
            </p>
          </div>
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              markFollowed(userId);
              setPhase("leaving");
            }}
            className="li-follow relative flex min-h-11 shrink-0 items-center overflow-hidden rounded-full bg-white px-5 text-sm font-semibold hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-sm:px-4"
          >
            Follow
            <span className="li-shine" aria-hidden="true" />
          </a>
          <button
            onClick={() => setPhase("leaving")}
            aria-label="Close"
            className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/90 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <span className="li-logo" aria-hidden="true">
        <svg viewBox="0 0 256 256" width="32" height="32" fill="currentColor">
          <path d="M218.123 218.127h-37.931v-59.403c0-14.165-.253-32.4-19.728-32.4c-19.756 0-22.779 15.434-22.779 31.369v60.43h-37.93V95.967h36.413v16.694h.51a39.91 39.91 0 0 1 35.928-19.733c38.445 0 45.533 25.288 45.533 58.186zM56.955 79.27c-12.157.002-22.014-9.852-22.016-22.009s9.851-22.014 22.008-22.016c12.157-.003 22.014 9.851 22.016 22.008A22.013 22.013 0 0 1 56.955 79.27m18.966 138.858H37.95V95.967h37.97z" />
        </svg>
      </span>
    </aside>
  );
}
