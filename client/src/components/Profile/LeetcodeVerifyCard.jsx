import { useContext, useState } from "react";
import { toast } from "react-hot-toast";
import { ShieldCheck, Copy } from "lucide-react";
import { startLeetcodeVerification, checkLeetcodeVerification } from "../../api/platformApi.js";
import { UserContext } from "../../context/UserContext.jsx";

// Shown to the owner until their LeetCode account is verified. Milestones
// only count verified accounts.
function LeetcodeVerifyCard({ handle, onVerified }) {
  const { markLeetcodeVerified } = useContext(UserContext);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);

  const finish = () => {
    markLeetcodeVerified(); // takes the floating reminder away
    onVerified?.();
  };

  const start = async () => {
    setBusy(true);
    try {
      const res = await startLeetcodeVerification();
      if (res.data.verified) finish();
      else setPending(res.data);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Couldn't start verification");
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      await checkLeetcodeVerification();
      toast.success("LeetCode account verified");
      finish();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Verification failed");
      if (e?.response?.status === 410) setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    navigator.clipboard?.writeText(pending.code).then(() => toast.success("Copied"));
  };

  return (
    <div className="w-full bg-brand/10 rounded-xl p-7 text-foreground max-sm:p-5">
      <div className="flex items-start gap-3">
        <ShieldCheck className="text-brand shrink-0 mt-0.5" size={20} />
        <div className="flex-1 min-w-0">
          <p className="font-semibold">Verify that {handle} is your LeetCode account</p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Put the code we give you in your LeetCode ReadMe, save it, then come back and press Check. Milestones only
            count verified accounts.
          </p>

          {!pending ? (
            <button
              onClick={start}
              disabled={busy}
              className="mt-3 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground text-sm font-semibold cursor-pointer"
            >
              {busy ? "Please wait..." : "Get my code"}
            </button>
          ) : (
            <>
            <ol className="mt-4 text-sm text-foreground/85 list-decimal pl-5 flex flex-col gap-2.5">
              <li>
                Copy this code:{" "}
                <button
                  onClick={copy}
                  className="inline-flex items-center gap-1.5 font-mono bg-foreground/10 px-2 py-0.5 rounded cursor-pointer"
                >
                  {pending.code} <Copy size={12} />
                </button>
              </li>
              <li>
                Open{" "}
                <a
                  href="https://leetcode.com/settings/profile/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand underline"
                >
                  your LeetCode profile settings
                </a>{" "}
                while signed in as <b>{handle}</b>.
              </li>
              <li>
                Paste the code into <b>ReadMe</b> and save. You can keep anything already written there.
              </li>
              <li>
                Come back here and{" "}
                <button
                  onClick={check}
                  disabled={busy}
                  className="px-3 py-1 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground font-semibold cursor-pointer"
                >
                  {busy ? "Checking..." : "Check"}
                </button>
              </li>
            </ol>
            <p className="mt-3 text-xs text-subtle-foreground">
              The code works for 30 minutes. Once you're verified, you can delete it from LeetCode.
            </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default LeetcodeVerifyCard;
