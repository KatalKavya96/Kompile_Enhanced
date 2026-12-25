export const LINKEDIN_URL = "https://www.linkedin.com/company/lcc-nst/";

// When the follow bar appears. It waits a little after the page opens, leaves
// by itself, and then stays away for a few days.
export const SHOW_AFTER_MS = 8_000;
export const STAY_MS = 20_000;
const DAYS_BETWEEN = 3;

// Remembered per student in this browser: "followed", or when the bar was last
// shown. LinkedIn doesn't tell us who follows, so a click on Follow counts.
const keyFor = (userId) => `linkedin-bar-${userId}`;
const FOLLOWED = "followed";

function save(userId, value) {
  try {
    localStorage.setItem(keyFor(userId), value);
  } catch {
    // Storage is blocked; isBarDue keeps the bar away.
  }
}
export const markShown = (userId) => save(userId, String(Date.now()));
export const markFollowed = (userId) => save(userId, FOLLOWED);

export function isBarDue(userId) {
  try {
    const saved = localStorage.getItem(keyFor(userId));
    if (saved === FOLLOWED) return false;
    return !saved || Date.now() - Number(saved) >= DAYS_BETWEEN * 24 * 60 * 60 * 1000;
  } catch {
    return false; // Without storage it would come back on every visit.
  }
}
