// When the Juspay OA starts; the countdown runs to this moment. No start time
// has been announced, so it is midnight in India. Change it here once known.
export const OA_STARTS = new Date("2027-01-05T00:00:00+05:30");
export const DRIVE_LABEL = "5 January";
export const JUSPAY_PATH = "/workspace/juspay-oa";

const indiaDay = (date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

// The golden highlight on the home page and in the sidebar ends by itself after
// the day of the drive; the Juspay OA tab stays.
export const driveIsOver = (now = new Date()) => indiaDay(now) > indiaDay(OA_STARTS);

// The sidebar ring stops moving for the day once the student opens the tab.
const SEEN_KEY = "juspay-oa-opened";
export function openedToday() {
  try {
    return localStorage.getItem(SEEN_KEY) === new Date().toDateString();
  } catch {
    return false; // Storage is blocked.
  }
}
export function markOpenedToday() {
  try {
    localStorage.setItem(SEEN_KEY, new Date().toDateString());
  } catch {
    // Storage is blocked: the ring keeps moving.
  }
}
