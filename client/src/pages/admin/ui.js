export const card = "bg-card rounded-2xl border border-border p-5 text-foreground";
export const input =
  "bg-muted border border-border rounded-lg px-3 py-2 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand";
export const btn =
  "px-3 py-2 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors";
export const primary = `${btn} bg-primary hover:bg-primary-hover text-primary-foreground`;
export const ghost = `${btn} bg-foreground/5 hover:bg-foreground/10 text-foreground`;
export const danger = `${btn} bg-destructive/15 hover:bg-destructive/25 text-destructive`;

export const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "-");
export const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
