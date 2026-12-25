import { CheckCircle2, XCircle } from "lucide-react";

// A contest or mock result against its pass mark. Only the highest score is
// coloured, because it alone decides the pass; the words carry the same
// meaning for anyone who can't tell the colours apart.
function EventResult({ passMark, highest, average, className = "" }) {
  const passed = highest != null && highest >= passMark;
  const Icon = passed ? CheckCircle2 : XCircle;
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground ${className}`}>
      <span>Pass mark {passMark}%</span>
      {highest == null ? (
        <span>No score yet</span>
      ) : (
        <span className={`inline-flex items-center gap-1 font-semibold ${passed ? "text-success" : "text-destructive"}`}>
          Highest {highest}% <Icon size={14} aria-hidden="true" /> {passed ? "Passed" : "Not yet"}
        </span>
      )}
      {average != null && <span>Average {average}%</span>}
    </span>
  );
}

export default EventResult;
