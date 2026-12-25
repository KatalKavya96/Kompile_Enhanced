import { useContext, useEffect, useState, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ExternalLink, FileText, Briefcase, Trash2, ClipboardList, Globe } from "lucide-react";
import { UserContext } from "../../context/UserContext";
import { listResources, createResource, deleteResource } from "../../api/resources.api.js";

const TABS = [
  { id: "sheets", label: "Sheets", icon: FileText },
  { id: "company", label: "Company-wise", icon: Briefcase },
  { id: "newton-oa", label: "Newton OAs", icon: ClipboardList },
  { id: "external", label: "External", icon: Globe },
];

const input =
  "bg-muted border border-border rounded-lg px-3 py-2 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand";

function Shortcut({ to, title, text }) {
  return (
    <Link to={to} className="block bg-card border border-border rounded-2xl p-6 hover:border-brand/40 transition-colors">
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground mt-1">{text}</p>
    </Link>
  );
}

function AddResource({ category, onAdded }) {
  const [form, setForm] = useState({ title: "", url: "", description: "", company: "", tags: "" });
  const [saving, setSaving] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createResource({ ...form, category, tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean) });
      toast.success("Added");
      setForm({ title: "", url: "", description: "", company: "", tags: "" });
      onAdded();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't add it");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="bg-card border border-dashed border-border rounded-2xl p-4 grid gap-2 sm:grid-cols-2">
      <p className="sm:col-span-2 text-sm font-semibold text-foreground">Add a link (admins only)</p>
      <input name="title" required maxLength={120} placeholder="Title" value={form.title} onChange={set} className={input} />
      <input name="url" required type="url" maxLength={500} placeholder="https://..." value={form.url} onChange={set} className={input} />
      <input name="company" maxLength={60} placeholder="Company (optional)" value={form.company} onChange={set} className={input} />
      <input name="tags" placeholder="Tags, comma separated" value={form.tags} onChange={set} className={input} />
      <input name="description" maxLength={300} placeholder="Short description (optional)" value={form.description} onChange={set} className={`${input} sm:col-span-2`} />
      <button disabled={saving} className="sm:col-span-2 justify-self-start px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground text-sm font-semibold cursor-pointer">
        {saving ? "Adding..." : "Add"}
      </button>
    </form>
  );
}

function LinkList({ category, isAdmin }) {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState("");
  const load = useCallback(async () => {
    try {
      setItems(await listResources(category));
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't load resources");
      setItems([]);
    }
  }, [category]);
  useEffect(() => { setItems(null); load(); }, [load]);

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
    <div className="flex flex-col gap-3">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, company or tag" className={`${input} max-w-md`} />
      {isAdmin && <AddResource category={category} onAdded={load} />}
      {!items ? (
        <p className="text-sm text-subtle-foreground">Loading...</p>
      ) : !shown.length ? (
        <p className="text-sm text-subtle-foreground">Nothing here yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((r) => (
            <li key={r._id} className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground hover:text-brand inline-flex items-center gap-1.5">
                  {r.title} <ExternalLink size={13} />
                </a>
                {isAdmin && (
                  <button onClick={() => remove(r._id)} aria-label={`Remove ${r.title}`} className="text-subtle-foreground hover:text-destructive cursor-pointer">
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
          ))}
        </ul>
      )}
    </div>
  );
}

function Resources() {
  const { user } = useContext(UserContext);
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "sheets";
  const isAdmin = user?.role === "admin";

  return (
    <div className="max-w-5xl mx-auto w-full p-4 sm:p-6 flex flex-col gap-4 text-foreground">
      <h1 className="text-2xl font-extrabold tracking-tight">Resources</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Resource types">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => setParams({ tab: id })}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
              tab === id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </nav>
      {tab === "sheets" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Shortcut to="/workspace/sheets" title="DSA sheets" text="Striver A2Z, Love Babbar 450 and the other practice sheets, with your progress." />
          <Shortcut to="/workspace/bookmarks" title="Your bookmarks" text="Questions you saved for later." />
        </div>
      )}
      {tab === "company" && (
        <Shortcut to="/workspace/company-kit" title="Company-wise questions" text="Questions asked by each company in the last 30 days, with your progress." />
      )}
      {tab === "newton-oa" && <LinkList category="newton-oa" isAdmin={isAdmin} />}
      {tab === "external" && <LinkList category="external" isAdmin={isAdmin} />}
    </div>
  );
}

export default Resources;
