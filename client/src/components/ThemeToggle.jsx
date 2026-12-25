import { Moon, Sun } from "lucide-react";
import { setDark, useIsDark } from "../lib/theme";
import { cn } from "../lib/utils";

export default function ThemeToggle({ className }) {
  const dark = useIsDark();
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={() => setDark(!dark)}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
