// Contest times are shown in India time wherever the browser is.
const timeZone = "Asia/Kolkata";

export const indiaDay = (date) => new Date(date).toLocaleDateString("en-CA", { timeZone }); // YYYY-MM-DD
export const indiaTime = (date) =>
  new Date(date).toLocaleTimeString("en-IN", { timeZone, hour: "numeric", minute: "2-digit", hour12: true });
// The same moment written as India's clock shows it: 2026-12-27T08:00:00+05:30
export const indiaIso = (date) =>
  `${indiaDay(date)}T${new Date(date).toLocaleTimeString("en-GB", { timeZone })}+05:30`;
