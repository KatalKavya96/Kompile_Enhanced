import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GOOGLE_ATTEMPT } from "../lib/googleAttempt";

const GOOGLE_URL = `${import.meta.env.VITE_API_BASE_URL?.replace("/api/v1", "") ?? "http://localhost:8000"}/api/v1/auth/google`;

// The Google button with the college-only rule under it, and an error above it
// when a sign-in fails. Google stops most outside accounts on its own page and
// never sends them back, so coming back here with an attempt still open (the
// Back button) counts as a failed sign-in too.
export default function GoogleSignIn({ id, label, domains }) {
  const [params] = useSearchParams();
  const [unfinished, setUnfinished] = useState(() => sessionStorage.getItem(GOOGLE_ATTEMPT) !== null);

  useEffect(() => {
    sessionStorage.removeItem(GOOGLE_ATTEMPT);
    // Browsers may restore the page as it was left, without loading it again.
    const onShow = (e) => {
      if (!e.persisted || sessionStorage.getItem(GOOGLE_ATTEMPT) === null) return;
      sessionStorage.removeItem(GOOGLE_ATTEMPT);
      setUnfinished(true);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const wrongAccount = params.get("error") === "college_only";
  const failed = wrongAccount || unfinished || params.has("error");
  const address = domains.map((d) => `@${d}`).join(" or ");

  return (
    <>
      {failed && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground">
          <p className="font-semibold text-destructive">Login with your Rishihood college ID only</p>
          <p className="mt-1">
            {wrongAccount ? "That Google account isn't a student college ID." : "Google sign-in didn't finish."}{" "}
            {address ? `Try again and pick your ${address} account.` : "Try again and pick your college account."}
          </p>
        </div>
      )}
      <a
        id={id}
        href={GOOGLE_URL}
        onClick={() => sessionStorage.setItem(GOOGLE_ATTEMPT, "1")}
        className="w-full flex items-center justify-center gap-3 bg-muted hover:bg-accent border border-border hover:border-input text-foreground font-medium text-sm rounded-lg py-2.5 transition-all duration-200 cursor-pointer no-underline"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {label}
      </a>
      <p className="text-center text-xs text-muted-foreground">
        Rishihood college ID only{address && <> ({address})</>}. Personal Gmail won't work.
      </p>
    </>
  );
}
