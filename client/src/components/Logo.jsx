import { cn } from "../lib/utils";

// The mark and name together. Size it with a text class; the mark follows.
export default function Logo({ className }) {
  return (
    <span className={cn("inline-flex items-center gap-[0.35em] whitespace-nowrap text-2xl font-extrabold tracking-[-0.03em] text-foreground", className)}>
      <img src="/logo.svg" alt="" className="size-[1.45em]" />
      <span>
        LCC <span className="text-brand">DSA</span>
      </span>
    </span>
  );
}
