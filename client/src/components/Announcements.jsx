import { useEffect, useState } from "react";
import { getAnnouncements } from "../api/announcements.api";
import AnnouncementText from "./AnnouncementText";

const FIRST = 3;
const day = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Notices from the admins, newest first. Shows nothing when there are none.
export default function Announcements() {
  const [items, setItems] = useState([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    // The rest of the home page works without them, so a failure stays quiet.
    getAnnouncements().then((list) => { if (active) setItems(list); }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!items.length) return null;
  const shown = showAll ? items : items.slice(0, FIRST);

  return (
    <section className="panel" aria-labelledby="announcements-title">
      <h2 id="announcements-title" className="text-sm font-medium text-muted-foreground">Announcements</h2>
      <ul className="mt-1 divide-y divide-border">
        {shown.map(({ _id, text, createdAt }) => (
          <li key={_id} className="flex items-baseline justify-between gap-6 py-4 last:pb-0">
            <div className="min-w-0"><AnnouncementText text={text} /></div>
            <time dateTime={createdAt} className="shrink-0 text-xs text-subtle-foreground">{day(createdAt)}</time>
          </li>
        ))}
      </ul>
      {items.length > FIRST && (
        <button onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="mt-4 cursor-pointer text-sm text-brand hover:underline">
          {showAll ? "Show fewer" : `Show ${items.length - FIRST} older`}
        </button>
      )}
    </section>
  );
}
