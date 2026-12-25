// "9999010320", or null when it isn't one. Spreadsheets save long numbers as
// 9999010320.0, and as 9.99901E+09 when the column is too narrow; the second
// has lost digits, so it is refused.
export const normalizeEnrollmentNo = (value) => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).replace(/\s/g, "").replace(/\.0+$/, "").toUpperCase();
  return /^[A-Z0-9/-]{4,20}$/.test(text) ? text : null;
};
