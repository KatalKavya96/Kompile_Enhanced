import { useEffect, useState } from "react";
import { OA_STARTS, driveIsOver } from "../../lib/juspay";

const UNITS = [["days", 86_400], ["hrs", 3_600], ["min", 60], ["sec", 1]];

// Live time left until the Juspay OA.
export default function Countdown() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (driveIsOver(now)) return null;
  let left = Math.floor((OA_STARTS - now) / 1000);
  if (left <= 0) return <p className="text-lg font-bold">Today is the day</p>;
  const parts = UNITS.map(([unit, size]) => {
    const value = Math.floor(left / size);
    left %= size;
    return [unit, value];
  });

  // Screen readers get one calm sentence instead of a number every second.
  return (
    <div role="timer" aria-label={`${parts[0][1]} days and ${parts[1][1]} hours until the Juspay OA`}>
      <div className="flex gap-4" aria-hidden="true">
        {parts.map(([unit, value]) => (
          <div key={unit} className="min-w-9 text-center">
            <p className="text-2xl font-bold leading-none">{String(value).padStart(2, "0")}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">{unit}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
