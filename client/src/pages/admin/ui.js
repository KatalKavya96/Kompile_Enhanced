export const card = "panel";
export const input =
  "bg-muted border border-border rounded-lg px-3 py-2 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand";
export const btn =
  "px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors";
export const primary = `${btn} bg-primary hover:bg-primary-hover text-primary-foreground`;
export const ghost = `${btn} bg-muted hover:bg-accent text-foreground`;
export const danger = `${btn} bg-destructive/15 hover:bg-destructive/25 text-destructive`;

export const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "-");
export const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
export const share = (count, total) => (total ? `${Math.round((count / total) * 100)}%` : "-");
