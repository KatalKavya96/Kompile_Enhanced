import { useEffectsEnabled } from "../lib/milestoneEffects";
import "./eventRing.css";

// A coloured border around its children, with a light running along it while
// `moving`. `tone` is "gold" for Juspay or "newton" for Newton contests. The
// effects switch in the account menu stills it too.
export default function EventRing({ tone = "gold", moving = false, children }) {
  const effects = useEffectsEnabled();
  return <div className="event-ring" data-tone={tone} data-moving={moving && effects}>{children}</div>;
}
