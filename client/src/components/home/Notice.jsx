import { useEffect, useState } from "react";
import { Megaphone, X } from "lucide-react";
import { getAnnouncements } from "../../api/announcements.api";
import AnnouncementText from "../AnnouncementText";

const CLOSED_KEY = "announcement-closed";
function readClosed() {
  try {
    return localStorage.getItem(CLOSED_KEY);
  } catch {
    return null; // Storage is blocked.
  }
}

// The newest announcement from the admins, with older ones behind a button.
// Closing it lasts, in this browser, until a newer one is posted.
export default function Notice() {
  const [items, setItems] = useState([]);
  const [closed, setClosed] = useState(readClosed);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    // The rest of the home page works without them, so a failure stays quiet.
    getAnnouncements().then((list) => { if (active) setItems(list); }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!items.length || items[0]._id === closed) return null;
  const close = () => {
    setClosed(items[0]._id);
    try {
      localStorage.setItem(CLOSED_KEY, items[0]._id);
    } catch {
      // Storage is blocked: it stays closed until the page is reloaded.
    }
  };

  return (
    <section aria-label="Announcements" className="flex items-start gap-3">
      <Megaphone size={18} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <ul className="flex flex-col gap-3">
          {(showAll ? items : items.slice(0, 1)).map(({ _id, text }) => <li key={_id}><AnnouncementText text={text} /></li>)}
        </ul>
        {items.length > 1 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="mt-1 cursor-pointer py-1 text-sm text-brand hover:underline">
            {showAll ? "Show only the newest" : `Show ${items.length - 1} older`}
          </button>
        )}
      </div>
      <button type="button" onClick={close} aria-label="Close announcements" className="-my-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground">
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
