import { useEffectsEnabled } from "../../lib/milestoneEffects";
import "./goldRing.css";

// A golden border around its children, with a light running along it while
// `moving`. The effects switch in the account menu stills it too.
export default function GoldRing({ moving = true, className = "", children }) {
  const effects = useEffectsEnabled();
  return <div className={`gold-ring ${className}`} data-moving={moving && effects}>{children}</div>;
}
