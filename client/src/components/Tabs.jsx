const STYLES = {
  line: {
    row: "gap-7 max-sm:gap-5 border-b border-border",
    tab: "border-b-2 pb-3",
    on: "border-brand text-foreground",
    off: "border-transparent text-muted-foreground hover:text-foreground",
  },
  pill: {
    row: "gap-1",
    tab: "rounded-lg px-3.5 py-2",
    on: "bg-foreground/10 text-foreground",
    off: "text-muted-foreground hover:text-foreground",
  },
};

// A row of text tabs. `tabs` is [{ id, label }]. Use the "pill" look for tabs
// inside a tab, so the two rows don't read as one.
export default function Tabs({ tabs, value, onChange, label, look = "line", className = "" }) {
  const style = STYLES[look];
  return (
    <div role="group" aria-label={label} className={`flex overflow-x-auto ${style.row} ${className}`} style={{ scrollbarWidth: "none" }}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          aria-pressed={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`shrink-0 cursor-pointer text-sm font-medium transition-colors ${style.tab} ${value === tab.id ? style.on : style.off}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
