import { useCallback, useContext, useEffect, useState } from "react";
import { UserContext } from "../../context/UserContext";
import { applyMilestoneTheme, nextOpening, prefersLessMotion, useEffectsEnabled } from "../../lib/milestoneEffects";
import CursorTrail from "./CursorTrail";
import Opening from "./Opening";

const DRAWN_LEVELS = 5; // An admin can add levels that have no artwork yet.

// The signed-in student's own theme, opening and cursor trail. Only they see
// these, and only for the approved milestone.
export default function MilestoneEffects() {
  const { user, isAuthLoading } = useContext(UserContext);
  const enabled = useEffectsEnabled();
  const [opening, setOpening] = useState(null);
  const level = enabled && !user?.notOnList ? Math.min(user?.milestone || 0, DRAWN_LEVELS) : 0;
  const userId = user?.id;

  useEffect(() => {
    if (!isAuthLoading) applyMilestoneTheme(level);
  }, [level, isAuthLoading]);

  useEffect(() => {
    if (!level || !userId || prefersLessMotion()) return;
    const kind = nextOpening(userId, level);
    if (kind) setOpening(kind);
  }, [level, userId]);

  const close = useCallback(() => setOpening(null), []);
  if (!level || prefersLessMotion()) return null;
  return (
    <>
      <CursorTrail level={level} />
      {opening && <Opening level={level} name={user.fullname || user.name} kind={opening} onDone={close} />}
    </>
  );
}
