import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { getAllAnnouncements, postAnnouncement, removeAnnouncement, updateAnnouncement } from "../../api/announcements.api.js";
import AnnouncementText from "../../components/AnnouncementText.jsx";
import { card, input, primary, danger, ghost, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const MAX = 500;
const todayInIndia = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const day = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Posts a new one, or edits `item`.
function AnnouncementForm({ item, onSaved, onCancel }) {
  const [text, setText] = useState(item?.text ?? "");
  const [lastDay, setLastDay] = useState(item?.lastDay ?? "");
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (item) await updateAnnouncement(item._id, { text, lastDay });
      else await postAnnouncement({ text, lastDay });
      toast.success(item ? "Announcement updated" : "Posted on every student's home page");
      setText("");
      setLastDay("");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't save the announcement"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <textarea
          aria-label="Announcement"
          required
          rows={3}
          maxLength={MAX}
          placeholder="e.g. OA 3 is on Saturday at 10 AM"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${input} block w-full resize-y`}
        />
        <p className="mt-1.5 text-right text-xs text-subtle-foreground">{text.length} / {MAX}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          Last day to show it (optional)
          <input type="date" min={todayInIndia()} value={lastDay} onChange={(e) => setLastDay(e.target.value)} className={input} />
        </label>
        <div className="ml-auto flex gap-3">
          {onCancel && <button type="button" onClick={onCancel} className={ghost}>Cancel</button>}
          <button disabled={saving || !text.trim()} className={primary}>{saving ? "Saving..." : item ? "Save" : "Post"}</button>
        </div>
      </div>
    </form>
  );
}

function Item({ item, onChanged }) {
  const [mode, setMode] = useState("view"); // "view", "edit" or "remove"
  const [removing, setRemoving] = useState(false);
  const done = () => { setMode("view"); onChanged(); };
  const remove = async () => {
    setRemoving(true);
    try {
      await removeAnnouncement(item._id);
      toast.success("Announcement removed");
      done();
    } catch (err) {
      toast.error(errMsg(err, "Couldn't remove the announcement"));
      setRemoving(false);
    }
  };
  if (mode === "edit") return <li className="py-5"><AnnouncementForm item={item} onSaved={done} onCancel={() => setMode("view")} /></li>;
  const until = !item.lastDay ? "Shows until you remove it" : `${item.live ? "Shows until" : "Ended on"} ${day(item.lastDay)}`;
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-5">
      <div className={`min-w-0 flex-1 basis-64 ${item.live ? "" : "text-muted-foreground"}`}>
        <AnnouncementText text={item.text} />
        <p className="mt-1.5 text-xs text-subtle-foreground">Posted {day(item.createdAt)} · {until}</p>
      </div>
      {mode === "remove" ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>Remove it for everyone?</span>
          <button disabled={removing} onClick={remove} className={danger}>Remove</button>
          <button onClick={() => setMode("view")} className={ghost}>Keep it</button>
        </div>
      ) : (
        <div className="flex gap-3">
          <button onClick={() => setMode("edit")} className={ghost}>Edit</button>
          <button onClick={() => setMode("remove")} className={danger}>Remove</button>
        </div>
      )}
    </li>
  );
}

function Announcements() {
  const [items, setItems] = useState(null);
  const load = useCallback(
    () => getAllAnnouncements().then(setItems).catch((err) => toast.error(errMsg(err, "Couldn't load the announcements"))),
    [],
  );
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div className={card}>
        <h3 className="mb-4 font-semibold">New announcement</h3>
        <AnnouncementForm onSaved={load} />
      </div>
      <div className={card}>
        <h3 className="font-semibold">Posted</h3>
        {!items ? <Empty>Loading...</Empty> : !items.length ? <Empty>Nothing posted yet.</Empty> : (
          <ul className="divide-y divide-border">
            {items.map((item) => <Item key={item._id} item={item} onChanged={load} />)}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Announcements;
