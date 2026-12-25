import { useContext, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import Navbar from "../Navbar.jsx";
import PageHeader from "../PageHeader.jsx";
import PageShell from "../PageShell.jsx";
import { getBasicInfo, updateBasicInfo } from "../../api/auth.api.js";
import { syncAll } from "../../api/platformApi.js";
import { UserContext } from "../../context/UserContext.jsx";
import { batchOptions } from "../../lib/batch.js";

const inputClass =
  "w-full rounded-lg border border-border bg-muted px-4 py-2.5 text-sm outline-none focus:border-brand";

function Field({ id, label, hint, children }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-medium">
        {label} {hint && <span className="font-normal text-subtle-foreground">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

const handleOf = (user, platform) =>
  user.connectedPlatforms?.find((p) => p.platform === platform)?.username || "";

function toForm(user) {
  const [firstName = "", ...rest] = (user.fullname || "").split(" ");
  return {
    firstName,
    lastName: rest.join(" "),
    bio: user.bio || "",
    graduationYear: user.education?.graduationYear || "",
    leetcodeusername: handleOf(user, "leetcode"),
    codeforcesusername: handleOf(user, "codeforces"),
  };
}

function UserData() {
  const { user, login } = useContext(UserContext);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getBasicInfo()
      .then(({ data }) => {
        setSaved(toForm(data.user));
        setForm(toForm(data.user));
      })
      .catch((error) => toast.error(error.response?.data?.message || "Couldn't load your details"));
  }, []);

  const onChange = ({ target }) => setForm((f) => ({ ...f, [target.name]: target.value }));

  const sync = async () => {
    const id = toast.loading("Syncing your accounts...");
    try {
      const result = await syncAll();
      if (result.data?.failed) toast.error(result.message, { id });
      else toast.success("Accounts synced", { id });
    } catch {
      toast.error("Sync failed. Try again from your profile.", { id });
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await updateBasicInfo(form);
      const next = toForm(data.user);
      const accountsChanged =
        next.leetcodeusername !== saved.leetcodeusername || next.codeforcesusername !== saved.codeforcesusername;
      login(data.user);
      setSaved(next);
      setForm(next);
      toast.success("Saved");
      if (accountsChanged) sync();
    } catch (error) {
      toast.error(error.response?.data?.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const field = (name) => ({ id: name, name, value: form[name], onChange, className: inputClass });
  const changed = form && Object.keys(form).some((key) => String(form[key]) !== String(saved[key]));

  return (
    <PageShell>
      <Navbar />
      <main className="mx-auto w-full max-w-2xl px-6 pb-20 pt-[120px] text-foreground max-sm:px-4 max-sm:pt-[96px]">
        <Link
          to={`/workspace/profile/${user?.username ?? ""}`}
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Profile
        </Link>
        <PageHeader title="Settings" />

        {form && (
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
            <section className="panel grid gap-6 sm:grid-cols-2">
              <Field id="firstName" label="First name">
                <input {...field("firstName")} required maxLength={100} />
              </Field>
              <Field id="lastName" label="Last name">
                <input {...field("lastName")} maxLength={100} />
              </Field>
              <Field id="graduationYear" label="Batch">
                <select {...field("graduationYear")} required>
                  <option value="" disabled>Choose your batch</option>
                  {batchOptions(saved.graduationYear).map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field id="email" label="Email">
                <input id="email" value={user?.email || ""} readOnly className={`${inputClass} cursor-not-allowed text-subtle-foreground`} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="bio" label="Bio" hint="(optional)">
                  <textarea {...field("bio")} rows={2} maxLength={200} className={`${inputClass} resize-none`} />
                </Field>
              </div>
            </section>

            <section className="panel grid gap-6 sm:grid-cols-2">
              <Field id="leetcodeusername" label="LeetCode username">
                <input {...field("leetcodeusername")} maxLength={30} />
              </Field>
              <Field id="codeforcesusername" label="Codeforces handle" hint="(optional)">
                <input {...field("codeforcesusername")} maxLength={24} />
              </Field>
            </section>

            <button
              disabled={saving || !changed}
              className="cursor-pointer self-end rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </form>
        )}
      </main>
    </PageShell>
  );
}

export default UserData;
