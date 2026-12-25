import { useState } from "react";
import { toast } from "react-hot-toast";
import { ShieldCheck, Copy } from "lucide-react";
import { startLeetcodeVerification, checkLeetcodeVerification } from "../../api/platformApi.js";

// Shown to the owner until their LeetCode account is verified. Milestones
// only count verified accounts.
function LeetcodeVerifyCard({ handle, onVerified }) {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const res = await startLeetcodeVerification();
      if (res.data.verified) onVerified?.();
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
      onVerified?.();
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
    <div className="w-full bg-brand/10 rounded-xl border border-brand/30 p-4 text-foreground mb-3">
      <div className="flex items-start gap-3">
        <ShieldCheck className="text-brand shrink-0 mt-0.5" size={20} />
        <div className="flex-1 min-w-0">
          <p className="font-semibold">Verify that {handle} is your LeetCode account</p>
          <p className="text-sm text-muted-foreground mt-0.5">
            Milestones only count verified accounts. It takes a minute.
          </p>

          {!pending ? (
            <button
              onClick={start}
              disabled={busy}
              className="mt-3 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground text-sm font-semibold cursor-pointer"
            >
              {busy ? "Please wait..." : "Start verification"}
            </button>
          ) : (
            <ol className="mt-3 text-sm text-foreground/85 list-decimal pl-5 flex flex-col gap-2">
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
                  href="https://leetcode.com/profile/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand underline"
                >
                  your LeetCode profile settings
                </a>
                , paste it into <b>Summary</b> and save.
              </li>
              <li>
                Come back and{" "}
                <button
                  onClick={check}
                  disabled={busy}
                  className="px-3 py-1 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground font-semibold cursor-pointer"
                >
                  {busy ? "Checking..." : "Check now"}
                </button>
              </li>
              <li className="text-subtle-foreground">You can remove the code from LeetCode once verified. It expires in 30 minutes.</li>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

export default LeetcodeVerifyCard;
