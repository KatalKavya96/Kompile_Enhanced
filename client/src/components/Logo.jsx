import { cn } from "../lib/utils";

// The logo is the name itself. Size it with a text class.
export default function Logo({ className }) {
  return (
    <span className={cn("whitespace-nowrap text-2xl font-extrabold tracking-[-0.03em] text-foreground", className)}>
      LCC <span className="text-brand">DSA</span>
    </span>
  );
}
