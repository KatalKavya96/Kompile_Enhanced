import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { UserContext } from "../../context/UserContext";
import { completeOnboarding, logoutUser } from "../../api/auth.api";
import Logo from "../../components/Logo";

const currentYear = new Date().getFullYear();
// Matches the server's range: last year up to six years ahead.
const YEARS = Array.from({ length: 8 }, (_, i) => currentYear - 1 + i);

const inputClass =
  "w-full bg-muted border border-border rounded-lg px-4 py-2.5 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand transition-colors";

function Onboarding() {
  const navigate = useNavigate();
  const { user, login, logout } = useContext(UserContext);
  const [form, setForm] = useState({
    graduationYear: user.graduationYear ? String(user.graduationYear) : "",
    leetcodeUsername: user.platform_data?.leetcode?.username || "",
    codeforcesUsername: user.platform_data?.codeforces?.username || "",
  });
  const [saving, setSaving] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.graduationYear || !form.leetcodeUsername.trim()) {
      toast.error("Graduation year and LeetCode username are required");
      return;
    }
    setSaving(true);
    try {
      const res = await completeOnboarding({
        graduationYear: Number(form.graduationYear),
        leetcodeUsername: form.leetcodeUsername.trim(),
        codeforcesUsername: form.codeforcesUsername.trim(),
      });
      const updated = res?.data?.user;
      login(updated);
      toast.success("You're all set");
      navigate(`/workspace/profile/${updated?.username || user.username}`, { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const onSignOut = async () => {
    try {
      await logoutUser();
    } catch {
      // Signing out locally is enough if the server call fails.
    }
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Logo />
        <h1 className="text-foreground text-3xl font-extrabold mt-6 mb-1.5 tracking-tight">
          Set up your profile
        </h1>
        <p className="text-muted-foreground text-sm mb-6">
          We use your LeetCode data to track your milestone progress. One LeetCode account can be
          linked to only one student.
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="graduationYear" className="text-foreground/85 text-sm">
              Graduation year <span className="text-brand">*</span>
            </label>
            <select
              id="graduationYear"
              name="graduationYear"
              required
              value={form.graduationYear}
              onChange={onChange}
              className={inputClass}
            >
              <option value="" disabled>
                Choose your year
              </option>
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="leetcodeUsername" className="text-foreground/85 text-sm">
              LeetCode username <span className="text-brand">*</span>
            </label>
            <input
              id="leetcodeUsername"
              name="leetcodeUsername"
              required
              maxLength={30}
              pattern="[A-Za-z0-9_\-]+"
              title="Letters, numbers, _ and - only"
              placeholder="As in leetcode.com/u/your-username"
              value={form.leetcodeUsername}
              onChange={onChange}
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="codeforcesUsername" className="text-foreground/85 text-sm">
              Codeforces handle <span className="text-subtle-foreground">(optional)</span>
            </label>
            <input
              id="codeforcesUsername"
              name="codeforcesUsername"
              maxLength={24}
              placeholder="Leave empty if you don't use Codeforces"
              value={form.codeforcesUsername}
              onChange={onChange}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-primary hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed text-primary-foreground font-semibold text-base rounded-lg py-2.5 mt-1 cursor-pointer border-none transition-colors"
          >
            {saving ? "Saving..." : "Continue"}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="text-subtle-foreground hover:text-foreground/85 text-sm bg-transparent border-none cursor-pointer"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export default Onboarding;
