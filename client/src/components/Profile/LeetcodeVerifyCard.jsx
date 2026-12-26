import { useContext, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Copy, ExternalLink, FileText, LoaderCircle, Send, ShieldCheck } from "lucide-react";
import {
  checkLeetcodeVerification,
  startLeetcodeVerification,
  startSubmissionCheck,
} from "../../api/platformApi.js";
import { UserContext } from "../../context/UserContext.jsx";
import { useSubmissionCheck } from "./useSubmissionCheck.js";
import "./verify.css";

const PRIMARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer";

const WAYS = [
  {
    id: "submit",
    icon: Send,
    title: "Submit on LeetCode",
    tag: "Quicker",
    text: "We open a problem and you press Submit. A wrong answer is fine.",
  },
  {
    id: "readme",
    icon: FileText,
    title: "Add a code to your ReadMe",
    text: "Copy a code from here into your LeetCode profile.",
  },
];

// The server doesn't say why a request failed on its side; here it is nearly
// always LeetCode.
const reason = (error, otherwise) =>
  error.response?.status >= 500
    ? "LeetCode isn't answering right now. Try again in a minute."
    : error.response?.data?.message || otherwise;

const clock = (time) => new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function Choices({ onChoose, busy }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {WAYS.map(({ id, icon: Icon, title, tag, text }, i) => (
        <button
          key={id}
          onClick={() => onChoose(id)}
          disabled={Boolean(busy)}
          style={{ animationDelay: `${i * 90}ms` }}
          className="verify-ease group flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-brand disabled:cursor-wait motion-reduce:hover:translate-y-0"
        >
          <span className="flex w-full items-center gap-2">
            {busy === id
              ? <LoaderCircle size={18} className="animate-spin text-brand" aria-hidden="true" />
              : <Icon size={18} className="text-brand" aria-hidden="true" />}
            {tag && <span className="ml-auto rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">{tag}</span>}
          </span>
          <span className="font-semibold">{title}</span>
          <span className="text-sm text-muted-foreground">{text}</span>
        </button>
      ))}
    </div>
  );
}

function SubmitSteps({ pending, waiting, unanswered, onOpen }) {
  const { problem, handle, expiresAt } = pending;
  return (
    <>
      <ol className="verify-ease mt-4 flex list-decimal flex-col gap-2.5 pl-5 text-sm text-foreground/85">
        <li>
          Open <b>{problem.title}</b> on LeetCode. Sign in there as <b>{handle}</b> if you aren't already.
        </li>
        <li>
          Press <b>Submit</b>. You don't have to solve it: any language and any answer will do, even a wrong one.
        </li>
        <li>We'll notice it and take you to your profile. If LeetCode stays open, come back to this tab.</li>
      </ol>
      <a href={problem.url} target="_blank" rel="noreferrer" onClick={onOpen} className={`${PRIMARY} mt-4`}>
        {waiting ? "Open LeetCode again" : "Open LeetCode"} <ExternalLink size={15} aria-hidden="true" />
      </a>
      {waiting && (
        <p role="status" className="verify-ease mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <LoaderCircle size={16} className="mt-0.5 shrink-0 animate-spin text-brand" aria-hidden="true" />
          {unanswered
            ? "LeetCode isn't answering right now. We'll keep trying."
            : "Waiting for your submission. It can take a few seconds to show up."}
        </p>
      )}
      <p className="mt-3 text-xs text-subtle-foreground">
        Submit before {clock(expiresAt)}. It must come from {handle}, so a submission from another account won't count.
      </p>
    </>
  );
}

function ReadmeSteps({ pending, busy, onCheck }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(pending.code).then(() => setCopied(true), () => {});
  };
  return (
    <>
      <ol className="verify-ease mt-4 flex list-decimal flex-col gap-2.5 pl-5 text-sm text-foreground/85">
        <li>
          Copy this code:{" "}
          <button
            onClick={copy}
            aria-label={`Copy ${pending.code}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-foreground/10 px-2 py-0.5 font-mono"
          >
            {pending.code} {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
          </button>
          {copied && <span role="status" className="ml-2 text-success">Copied</span>}
        </li>
        <li>
          Open{" "}
          <a href="https://leetcode.com/settings/profile/" target="_blank" rel="noopener noreferrer" className="text-brand underline">
            your LeetCode profile settings
          </a>{" "}
          while signed in as <b>{pending.handle}</b>.
        </li>
        <li>
          Paste the code into <b>ReadMe</b> and save. You can keep anything already written there.
        </li>
        <li>Come back here and press Check.</li>
      </ol>
      <button onClick={onCheck} disabled={busy} className={`${PRIMARY} mt-4`}>
        {busy ? "Checking..." : "Check"}
      </button>
      <p className="mt-3 text-xs text-subtle-foreground">
        The code works for 30 minutes. Once you're verified, you can delete it from LeetCode.
      </p>
    </>
  );
}

// Shown to the owner until their LeetCode account is verified. Milestones only
// count verified accounts. VerifyReminder says so once it is done.
export default function LeetcodeVerifyCard({ handle, className = "rounded-xl bg-brand/10 p-7 max-sm:p-5" }) {
  const { user, markLeetcodeVerified } = useContext(UserContext);
  const navigate = useNavigate();
  const [way, setWay] = useState(null); // an id from WAYS
  const [pending, setPending] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(null); // the way being started or checked
  const [error, setError] = useState("");
  const leetcodeTab = useRef(null);

  const finish = () => {
    // Does nothing when the browser has cut us off from that tab. Then the
    // student comes back by themselves and finds their profile open.
    leetcodeTab.current?.close();
    navigate(`/workspace/profile/${user.username}`);
    markLeetcodeVerified();
  };

  const back = (message = "") => {
    setWay(null);
    setPending(null);
    setWaiting(false);
    setError(message);
  };

  const choose = async (id) => {
    setBusy(id);
    setError("");
    try {
      const { data } = await (id === "submit" ? startSubmissionCheck() : startLeetcodeVerification());
      if (data.verified) return finish();
      setPending(data);
      setWay(id);
      setWaiting(Boolean(data.resumed)); // they may have submitted before a reload
    } catch (e) {
      setError(reason(e, "Couldn't start verification. Try again."));
    } finally {
      setBusy(null);
    }
  };

  // Keeps hold of the tab, so it can be closed afterwards. When the browser
  // blocks window.open, the link opens LeetCode in the usual way.
  const openLeetcode = (event) => {
    const tab = window.open(pending.problem.url, "_blank");
    if (tab) {
      event.preventDefault();
      leetcodeTab.current = tab;
    }
    setWaiting(true);
  };

  const { unanswered } = useSubmissionCheck({
    active: waiting,
    onVerified: finish,
    onStopped: (message) => back(message || "Verification stopped. Try again."),
  });

  const checkReadme = async () => {
    setBusy("readme");
    setError("");
    try {
      await checkLeetcodeVerification();
      finish();
    } catch (e) {
      const message = reason(e, "Verification failed. Try again.");
      if (e?.response?.status === 410) back(message);
      else setError(message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`w-full text-foreground ${className}`}>
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 shrink-0 text-brand" size={20} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words pr-8 font-semibold">Verify that {handle} is your LeetCode account</h2>
          {!way && (
            <p className="mt-1.5 text-sm text-muted-foreground">
              Choose how. Milestones only count verified accounts.
            </p>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          {!way && <Choices onChoose={choose} busy={busy} />}
          {way === "submit" && (
            <SubmitSteps pending={pending} waiting={waiting} unanswered={unanswered} onOpen={openLeetcode} />
          )}
          {way === "readme" && <ReadmeSteps pending={pending} busy={Boolean(busy)} onCheck={checkReadme} />}
          {way && (
            <button
              onClick={() => back()}
              className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={14} aria-hidden="true" /> Choose another way
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
