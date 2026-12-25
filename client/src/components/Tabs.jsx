// A row of text tabs. `tabs` is [{ id, label }].
export default function Tabs({ tabs, value, onChange, label, className = "" }) {
  return (
    <div role="group" aria-label={label} className={`flex gap-7 overflow-x-auto border-b border-border ${className}`} style={{ scrollbarWidth: "none" }}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          aria-pressed={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`shrink-0 cursor-pointer border-b-2 pb-3 text-sm font-medium transition-colors ${
            value === tab.id ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
