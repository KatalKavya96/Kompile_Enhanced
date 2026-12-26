import { useEffect, useEffectEvent, useState } from "react";
import { checkSubmission } from "../../api/platformApi.js";
import { endsChecking, nextCheckIn } from "../../lib/verification";

// While active, keeps asking the server whether the student has submitted on
// LeetCode, and asks at once when they come back to this tab.
export function useSubmissionCheck({ active, onVerified, onStopped }) {
  const [unanswered, setUnanswered] = useState(false); // LeetCode or our server is down
  const verified = useEffectEvent(onVerified);
  const stopped = useEffectEvent(onStopped);

  useEffect(() => {
    if (!active) return;
    const openedAt = Date.now();
    let done = false;
    let asking = false;
    let timer;

    const askLater = () => {
      timer = setTimeout(ask, nextCheckIn({ hidden: document.hidden, waitedMs: Date.now() - openedAt }));
    };
    async function ask() {
      if (asking || done) return;
      asking = true;
      clearTimeout(timer);
      try {
        const { data } = await checkSubmission();
        if (done) return;
        setUnanswered(false);
        if (data.verified) {
          done = true;
          verified();
        }
      } catch (error) {
        if (done) return;
        if (endsChecking(error.response?.status)) {
          done = true;
          stopped(error.response.data?.message);
        } else setUnanswered(true);
      } finally {
        asking = false;
        if (!done) askLater();
      }
    }
    const onReturn = () => { if (!document.hidden) ask(); };

    askLater();
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      done = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [active]);

  return { unanswered };
}
