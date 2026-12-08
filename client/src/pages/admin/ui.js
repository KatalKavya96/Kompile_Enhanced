export const card = "bg-[#141414] rounded-2xl border border-white/[0.08] p-5 text-white";
export const input =
  "bg-[#1c1c1c] border border-[#2e2e2e] rounded-lg px-3 py-2 text-white text-sm placeholder-gray-600 outline-none focus:border-orange-500";
export const btn =
  "px-3 py-2 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors";
export const primary = `${btn} bg-orange-500 hover:bg-orange-600 text-white`;
export const ghost = `${btn} bg-white/5 hover:bg-white/10 text-zinc-200`;
export const danger = `${btn} bg-red-500/15 hover:bg-red-500/25 text-red-300`;

export const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "-");
export const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
