import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { UserPlus } from "lucide-react";
import { getListAccess, setListAccess, uploadRoster } from "../../api/admin.api.js";
import { batchLabel } from "../../lib/batch.js";
import { card, danger, ghost, primary, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The switch that limits the site to the uploaded student list, and the
// accounts it shuts out. They are shown before it is turned on too.
function ListAccess({ onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () => getListAccess().then(setData).catch((e) => setError(errMsg(e, "Couldn't load who can join"))),
    [],
  );
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className={card}><Empty>{error || "Loading..."}</Empty></div>;
  const { on, listed, unlisted } = data;

  const change = async (next) => {
    setBusy(true);
    try {
      setData(await setListAccess(next));
      toast.success(next ? "Only your student list can use the site now" : "Any college account can use the site now");
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't change who can join"));
    } finally {
      setAsking(false);
      setBusy(false);
    }
  };

  const add = async ({ email, name }) => {
    setBusy(true);
    try {
      await uploadRoster([{ email, name }]);
      toast.success(`${name} is on the student list`);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e, "Couldn't add them"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="who-can-join" className={`${card} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="who-can-join" className="font-semibold">Who can join: {on ? "only your student list" : "any college account"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {on
              ? `The ${plural(listed, "student")} on the list and admins can use the site.`
              : "Turn this on to let in only the students on your list, and admins."}
          </p>
        </div>
        {on
          ? <button onClick={() => change(false)} disabled={busy} className={ghost}>Open to every batch</button>
          : !asking && <button onClick={() => setAsking(true)} disabled={busy || !listed} className={primary}>Allow only my list</button>}
      </div>
      {!listed && <p className="text-sm text-warning">Upload the student list below first. Until it has students, nobody is kept out.</p>}
      {asking && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4 text-sm">
          <p className="min-w-0 flex-1 basis-64">
            {unlisted.length
              ? `${plural(unlisted.length, "account")} below will lose access now. Nothing is deleted, and you can add anyone back.`
              : "Everyone with an account is on the list, so nobody loses access."}
          </p>
          <div className="flex gap-2">
            <button onClick={() => setAsking(false)} disabled={busy} className={ghost}>Cancel</button>
            <button onClick={() => change(true)} disabled={busy} className={unlisted.length ? danger : primary}>Yes, allow only my list</button>
          </div>
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold">Accounts not on the list ({unlisted.length})</h3>
        {!unlisted.length ? <p className="mt-1 text-sm text-muted-foreground">Everyone with an account is on the list.</p> : (
          <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto text-sm">
            {unlisted.map((s) => (
              <li key={s._id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 break-words">
                  {s.name}
                  <span className="block text-xs text-subtle-foreground">
                    {[s.email, s.graduationYear && `chose ${batchLabel(s.graduationYear)}`, `joined ${new Date(s.joinedAt).toLocaleDateString()}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button onClick={() => add(s)} disabled={busy} aria-label={`Add ${s.name} to the list`} className={`${ghost} inline-flex shrink-0 items-center gap-2`}>
                  <UserPlus size={14} /> Add
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default ListAccess;
