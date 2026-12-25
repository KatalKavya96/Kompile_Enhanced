import { useContext, useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { ExternalLink, Trash2 } from "lucide-react";
import { UserContext } from "../../context/UserContext";
import { listResources, createResource, deleteResource } from "../../api/resources.api.js";

const CATEGORIES = [
  { id: "newton-oa", label: "Newton OAs" },
  { id: "external", label: "Other links" },
];
const EMPTY_FORM = { category: "newton-oa", title: "", url: "", description: "", company: "", tags: "" };

const input =
  "bg-muted border border-border rounded-lg px-3 py-2 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand";

function AddResource({ onAdded }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createResource({ ...form, tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean) });
      toast.success("Added");
      setForm((f) => ({ ...EMPTY_FORM, category: f.category }));
      onAdded();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't add it");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="panel border-dashed grid gap-4 sm:grid-cols-2">
      <p className="sm:col-span-2 text-sm font-semibold text-foreground">Add a link (admins only)</p>
      <input name="title" required maxLength={120} placeholder="Title" value={form.title} onChange={set} className={input} />
      <input name="url" required type="url" maxLength={500} placeholder="https://..." value={form.url} onChange={set} className={input} />
      <input name="company" maxLength={60} placeholder="Company (optional)" value={form.company} onChange={set} className={input} />
      <input name="tags" placeholder="Tags, comma separated" value={form.tags} onChange={set} className={input} />
      <input name="description" maxLength={300} placeholder="Short description (optional)" value={form.description} onChange={set} className={input} />
      <select name="category" aria-label="Section" value={form.category} onChange={set} className={input}>
        {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <button disabled={saving} className="sm:col-span-2 justify-self-start px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground text-sm font-semibold cursor-pointer">
        {saving ? "Adding..." : "Add"}
      </button>
    </form>
  );
}

function ResourceCard({ resource: r, onRemove }) {
  return (
    <li className="panel flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground hover:text-brand inline-flex items-center gap-1.5">
          {r.title} <ExternalLink size={13} />
        </a>
        {onRemove && (
          <button onClick={() => onRemove(r._id)} aria-label={`Remove ${r.title}`} className="text-subtle-foreground hover:text-destructive cursor-pointer">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {r.company && <span className="px-2 py-0.5 rounded-full bg-foreground/10 text-foreground">{r.company}</span>}
        {r.level && <span className="px-2 py-0.5 rounded-full bg-brand/15 text-brand">Milestone {r.level}</span>}
        {r.tags?.map((t) => <span key={t} className="px-2 py-0.5 rounded-full bg-foreground/5 text-muted-foreground">#{t}</span>)}
      </div>
    </li>
  );
}

// The Resources tab of the Practice page: links that admins add.
export default function Resources() {
  const { user } = useContext(UserContext);
  const isAdmin = user?.role === "admin";
  const [items, setItems] = useState(null);
  const [q, setQ] = useState("");
  const load = useCallback(async () => {
    try {
      setItems(await listResources());
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't load resources");
      setItems((old) => old ?? []);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (id) => {
    try {
      await deleteResource(id);
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't remove it");
    }
  };

  const needle = q.trim().toLowerCase();
  const shown = (items || []).filter((r) =>
    !needle || [r.title, r.company, r.description, ...(r.tags || [])].join(" ").toLowerCase().includes(needle),
  );

  return (
    <div className="flex flex-col gap-6">
      {items?.length > 0 && (
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search resources" placeholder="Search title, company or tag" className={`${input} max-w-md`} />
      )}
      {isAdmin && <AddResource onAdded={load} />}
      {!items && <p className="text-sm text-subtle-foreground">Loading...</p>}
      {items && !shown.length && (
        <p className="text-sm text-subtle-foreground">{needle ? "No matches." : "Nothing here yet."}</p>
      )}
      {CATEGORIES.map(({ id, label }) => {
        const links = shown.filter((r) => r.category === id);
        return links.length > 0 && (
          <section key={id} className="flex flex-col gap-4">
            <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
            <ul className="grid gap-6 sm:grid-cols-2">
              {links.map((r) => <ResourceCard key={r._id} resource={r} onRemove={isAdmin ? remove : undefined} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
