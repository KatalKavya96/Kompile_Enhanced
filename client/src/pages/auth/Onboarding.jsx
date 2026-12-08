import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { UserContext } from "../../context/UserContext";
import { completeOnboarding, logoutUser } from "../../api/auth.api";

const currentYear = new Date().getFullYear();
// Matches the server's range: last year up to six years ahead.
const YEARS = Array.from({ length: 8 }, (_, i) => currentYear - 1 + i);

const inputClass =
  "w-full bg-[#1c1c1c] border border-[#2e2e2e] rounded-xl px-4 py-2.5 text-white text-sm placeholder-gray-600 outline-none focus:border-orange-500 transition-colors";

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
    <div className="min-h-screen bg-black flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <span className="text-white font-extrabold text-xl tracking-tight">
          Kom<span className="text-orange-500">pile</span>
        </span>
        <h1 className="text-white text-3xl font-extrabold mt-6 mb-1.5 tracking-tight">
          Set up your profile
        </h1>
        <p className="text-gray-400 text-sm mb-6">
          We use your LeetCode data to track your milestone progress. One LeetCode account can be
          linked to only one student.
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="graduationYear" className="text-gray-300 text-sm">
              Graduation year <span className="text-orange-500">*</span>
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
            <label htmlFor="leetcodeUsername" className="text-gray-300 text-sm">
              LeetCode username <span className="text-orange-500">*</span>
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
            <label htmlFor="codeforcesUsername" className="text-gray-300 text-sm">
              Codeforces handle <span className="text-gray-500">(optional)</span>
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
            className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-base rounded-xl py-2.5 mt-1 cursor-pointer border-none transition-colors"
          >
            {saving ? "Saving..." : "Continue"}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="text-gray-500 hover:text-gray-300 text-sm bg-transparent border-none cursor-pointer"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export default Onboarding;
