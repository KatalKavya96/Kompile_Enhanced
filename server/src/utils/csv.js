// Students choose their own names, and a spreadsheet runs a cell that starts
// with one of these as a formula. A leading quote keeps it as plain text.
const cell = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = String(value);
  const safe = /^\s*[=+\-@]/.test(text) || /^[\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

// The byte order mark makes Excel read names in UTF-8.
export const toCsv = (headers, rows) =>
  `\uFEFF${[headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
