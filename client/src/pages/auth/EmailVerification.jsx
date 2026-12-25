import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import PageShell from "../../components/PageShell";
import { verifyEmail, resendEmailVerification } from "../../api/auth.api";
import toast from "react-hot-toast";
import Logo from "../../components/Logo";
import ThemeToggle from "../../components/ThemeToggle";

const ArrowLeft = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
);

const MailIcon = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--brand)"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--success)"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const XCircleIcon = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--destructive)"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="m15 9-6 6M9 9l6 6" />
  </svg>
);

const LoaderIcon = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--brand)"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ animation: "ev-spin 1s linear infinite" }}
  >
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const RefreshIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M3 21v-5h5" />
  </svg>
);

const STATUS = {
  IDLE: "idle",
  VERIFYING: "verifying",
  SUCCESS: "success",
  ERROR: "error",
};

function ResendButton({ resending, cooldown, onResend }) {
  const disabled = resending || cooldown > 0;
  return (
    <button
      id="ev-resend-btn"
      onClick={onResend}
      disabled={disabled}
      className="w-full flex items-center justify-center gap-2 bg-muted hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed border border-border hover:border-brand/50 text-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer transition-all duration-200"
    >
      {resending ? (
        <>
          <span
            className="inline-block w-4 h-4 border-2 border-border border-t-brand rounded-full"
            style={{ animation: "ev-spin 0.8s linear infinite" }}
          />
          Sending…
        </>
      ) : cooldown > 0 ? (
        `Resend in ${cooldown}s`
      ) : (
        <>
          <RefreshIcon />
          Resend verification email
        </>
      )}
    </button>
  );
}

export default function EmailVerification() {
  const { token } = useParams();
  const navigate = useNavigate();
  // Read the email that was stored in sessionStorage during registration.
  // The user is NOT authenticated at this point.
  const [pendingEmail] = useState(
    () => sessionStorage.getItem("pendingVerificationEmail") || "",
  );
  const [status, setStatus] = useState(token ? STATUS.VERIFYING : STATUS.IDLE);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const verificationAttempted = useRef(false);

  useEffect(() => {
    if (!token) return;
    if (verificationAttempted.current) return;
    verificationAttempted.current = true;

    const doVerify = async () => {
      try {
        await verifyEmail(token);
        // Clear the stored email — verification is done.
        sessionStorage.removeItem("pendingVerificationEmail");
        setStatus(STATUS.SUCCESS);
      } catch {
        setStatus(STATUS.ERROR);
      }
    };
    doVerify();
  }, [token]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(
      () => setResendCooldown((c) => Math.max(0, c - 1)),
      1000,
    );
    return () => clearInterval(id);
  }, [resendCooldown]);

  const handleResend = async () => {
    if (resending || resendCooldown > 0) return;
    if (!pendingEmail) {
      toast.error(
        "Could not determine your email. Please try signing up again.",
      );
      return;
    }
    setResending(true);
    try {
      await resendEmailVerification(pendingEmail);
      toast.success("A new link is on its way if this account still needs verifying.");
      setResendCooldown(60);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to resend. Please try again.",
      );
    } finally {
      setResending(false);
    }
  };

  const panels = {
    [STATUS.VERIFYING]: {
      icon: <LoaderIcon />,
      iconBg: "color-mix(in srgb, var(--brand) 8%, transparent)",
      title: "Verifying your email…",
      subtitle: "Please wait while we confirm your email address.",
      body: null,
    },
    [STATUS.SUCCESS]: {
      icon: <CheckCircleIcon />,
      iconBg: "color-mix(in srgb, var(--success) 8%, transparent)",
      title: "Email verified!",
      subtitle: "Your account is now active. You can now log in to LCC DSA.",
      body: (
        <button
          id="ev-go-login"
          onClick={() => navigate("/login")}
          className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg"
        >
          Continue to Login
        </button>
      ),
    },
    [STATUS.ERROR]: {
      icon: <XCircleIcon />,
      iconBg: "color-mix(in srgb, var(--destructive) 8%, transparent)",
      title: "Link expired or already used",
      subtitle:
        "This can happen if you requested a new verification email — the old link is replaced. Click below to get a fresh link.",
      body: (
        <ResendButton
          resending={resending}
          cooldown={resendCooldown}
          onResend={handleResend}
        />
      ),
    },
    [STATUS.IDLE]: {
      icon: <MailIcon />,
      iconBg: "color-mix(in srgb, var(--brand) 8%, transparent)",
      title: "Check your inbox",
      subtitle:
        "We sent a verification link to your email. Click it to activate your account.",
      body: (
        <div className="flex flex-col gap-3">
          <ResendButton
            resending={resending}
            cooldown={resendCooldown}
            onResend={handleResend}
          />
          <p className="text-subtle-foreground text-xs text-center">
            Remember to check your{" "}
            <span className="text-muted-foreground">spam / junk</span> folder too.
          </p>
        </div>
      ),
    },
  };

  const panel = panels[status];

  return (
    <PageShell>
      <style>{`
        @keyframes ev-spin { to { transform: rotate(360deg); } }
        @keyframes ev-fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .ev-card { animation: ev-fadeUp 0.45s cubic-bezier(.22,1,.36,1) both; }
      `}</style>

      <div className="min-h-screen flex flex-col font-sans relative">
        {/* Navbar */}
        <nav className="relative z-50 flex items-center justify-between px-6 md:px-8 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <button
              id="ev-back-btn"
              onClick={() => navigate(-1)}
              className="text-foreground flex items-center p-1 cursor-pointer bg-transparent border-none hover:text-brand transition-colors"
              aria-label="Go back"
            >
              <ArrowLeft />
            </button>
            <Link to="/" className="no-underline">
              <Logo className="text-xl" />
            </Link>
          </div>
          <div className="flex items-center gap-5 max-sm:gap-3">
            <ThemeToggle />
            <Link
              to="/login"
              className="bg-primary text-primary-foreground px-4 md:px-5 py-2 rounded-lg font-semibold text-sm no-underline hover:bg-primary-hover transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-brand font-medium text-sm max-sm:hidden no-underline hover:text-brand transition-colors"
            >
              Sign Up
            </Link>
          </div>
        </nav>

        {/* Main */}
        <div className="relative z-50 flex flex-1 items-center justify-center px-4 py-12">
          <div className="ev-card w-full max-w-md relative">

            {/* Card */}
            <div className="relative z-10 bg-card border border-border rounded-xl p-10 max-sm:p-6 flex flex-col items-center gap-6 shadow-2xl">
              {/* Icon */}
              <div
                className="w-20 h-20 rounded-2xl flex items-center justify-center transition-colors duration-300"
                style={{ background: panel.iconBg }}
              >
                {panel.icon}
              </div>

              {/* Text */}
              <div className="text-center">
                <h1 className="text-foreground text-2xl font-extrabold tracking-tight mb-2">
                  {panel.title}
                </h1>
                <p className="text-muted-foreground text-sm leading-relaxed max-w-xs mx-auto">
                  {panel.subtitle}
                </p>
              </div>

              {/* Action */}
              {panel.body && (
                <>
                  <div className="w-full h-px bg-foreground/[0.06]" />
                  <div className="w-full">{panel.body}</div>
                </>
              )}

              {/* Footer */}
              <p className="text-subtle-foreground text-xs text-center">
                Need help?{" "}
                <span className="text-brand cursor-pointer hover:text-brand transition-colors">
                  Contact Support
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
