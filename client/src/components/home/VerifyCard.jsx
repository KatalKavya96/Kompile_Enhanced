import { useContext } from "react";
import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { UserContext } from "../../context/UserContext";
import { openVerify } from "../../lib/openVerify";

const ACTION = "flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-white px-5 text-sm font-semibold text-[#a81a29] hover:bg-white/90 max-sm:w-full";

// On the home page this takes the place of the floating notice.
export default function VerifyCard() {
  const { user } = useContext(UserContext);
  return (
    <section aria-labelledby="verify-title" className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl bg-[#c42131] px-7 py-6 text-white max-sm:px-5">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-4">
        <ShieldAlert size={26} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <h2 id="verify-title" className="text-lg font-bold leading-snug">Your LeetCode account isn't verified</h2>
          <p className="mt-1 text-sm text-white/90">Until you verify it, you can't earn a milestone and your problems don't count towards your rank.</p>
        </div>
      </div>
      {user.platform_data?.leetcode?.username
        ? <button type="button" onClick={openVerify} className={ACTION}>Verify now</button>
        : <Link to="/user_data" className={ACTION}>Add your LeetCode username</Link>}
    </section>
  );
}
