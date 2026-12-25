import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import PageShell from "../../components/PageShell";
import { forgotPassword, resetPassword } from "../../api/auth.api";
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

const KeyIcon = () => (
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
    <circle cx="7.5" cy="15.5" r="5.5" />
    <path d="m21 2-9.6 9.6" />
    <path d="m15.5 7.5 3 3L22 7l-3-3" />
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
    style={{ animation: "fp-spin 1s linear infinite" }}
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

const EyeIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" x2="22" y1="2" y2="22" />
  </svg>
);

const STATUS = {
  REQUEST: "request",
  SENT: "sent",
  RESET_FORM: "reset_form",
  RESET_SUCCESS: "reset_success",
  RESET_ERROR: "reset_error",
};

export default function Forgotpassword() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [status, setStatus] = useState(
    token ? STATUS.RESET_FORM : STATUS.REQUEST
  );
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (token) {
      setStatus(STATUS.RESET_FORM);
    } else {
      setStatus(STATUS.REQUEST);
    }
  }, [token]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const handleRequestReset = async (e) => {
    if (e) e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your email address");
      return;
    }

    setLoading(true);
    try {
      await forgotPassword({ email: email.trim() });
      setStatus(STATUS.SENT);
      setResendCooldown(60);
      toast.success("If that email has an account, a link is on its way.");
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to send reset link. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    if (e) e.preventDefault();

    if (!newPassword) {
      toast.error("Please enter your new password");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters long");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await resetPassword({ resetToken: token, newPassword });
      setStatus(STATUS.RESET_SUCCESS);
      toast.success("Password reset successfully!");
    } catch (err) {
      setStatus(STATUS.RESET_ERROR);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Token is invalid or expired."
      );
    } finally {
      setLoading(false);
    }
  };

  const panels = {
    [STATUS.REQUEST]: {
      icon: <KeyIcon />,
      iconBg: "color-mix(in srgb, var(--brand) 8%, transparent)",
      title: "Forgot password?",
      subtitle:
        "No worries! Enter your registered email address and we'll send you a password reset link.",
      body: (
        <form onSubmit={handleRequestReset} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 text-left">
            <label htmlFor="fp-email" className="text-foreground/85 text-sm font-medium">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-muted border border-border rounded-xl px-4 py-2.5 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand transition-colors"
            />
          </div>

          <button
            id="fp-submit-btn"
            type="submit"
            disabled={loading || !email.trim()}
            className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg flex items-center justify-center gap-2 mt-1"
          >
            {loading ? (
              <>
                <span
                  className="inline-block w-4 h-4 border-2 border-border border-t-border rounded-full"
                  style={{ animation: "fp-spin 0.8s linear infinite" }}
                />
                Sending link…
              </>
            ) : (
              "Send Reset Link"
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1 cursor-pointer bg-transparent border-none"
          >
            Return to sign in
          </button>
        </form>
      ),
    },

    [STATUS.SENT]: {
      icon: <MailIcon />,
      iconBg: "color-mix(in srgb, var(--brand) 8%, transparent)",
      title: "Check your inbox",
      subtitle: `If ${email || "that email"} has an account, a password reset link is on its way. Click the link inside to set a new password.`,
      body: (
        <div className="flex flex-col gap-3">
          <button
            id="fp-resend-btn"
            onClick={handleRequestReset}
            disabled={loading || resendCooldown > 0}
            className="w-full flex items-center justify-center gap-2 bg-muted hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed border border-border hover:border-brand/50 text-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer transition-all duration-200"
          >
            {loading ? (
              <>
                <span
                  className="inline-block w-4 h-4 border-2 border-border border-t-brand rounded-full"
                  style={{ animation: "fp-spin 0.8s linear infinite" }}
                />
                Sending…
              </>
            ) : resendCooldown > 0 ? (
              `Resend in ${resendCooldown}s`
            ) : (
              <>
                <RefreshIcon />
                Resend reset email
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg"
          >
            Back to Login
          </button>

          <p className="text-subtle-foreground text-xs text-center mt-1">
            Didn't receive the email? Check your{" "}
            <span className="text-muted-foreground">spam/junk</span> folder.
          </p>
        </div>
      ),
    },

    [STATUS.RESET_FORM]: {
      icon: <KeyIcon />,
      iconBg: "color-mix(in srgb, var(--brand) 8%, transparent)",
      title: "Set new password",
      subtitle: "Please create a strong password containing at least 8 characters.",
      body: (
        <form onSubmit={handleResetPassword} className="flex flex-col gap-4 text-left">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fp-new-password" className="text-foreground/85 text-sm font-medium">
              New Password
            </label>
            <div className="relative">
              <input
                id="fp-new-password"
                type={showPassword ? "text" : "password"}
                required
                autoFocus
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-muted border border-border rounded-xl px-4 py-2.5 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand transition-colors pr-10"
              />
              <button
                type="button"
                aria-label="Show or hide password"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle-foreground hover:text-foreground/85 transition-colors bg-transparent border-none cursor-pointer"
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fp-confirm-password" className="text-foreground/85 text-sm font-medium">
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="fp-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                required
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-muted border border-border rounded-xl px-4 py-2.5 text-foreground text-sm placeholder-subtle-foreground outline-none focus:border-brand transition-colors pr-10"
              />
              <button
                type="button"
                aria-label="Show or hide confirmation"
                onClick={() => setShowConfirmPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle-foreground hover:text-foreground/85 transition-colors bg-transparent border-none cursor-pointer"
              >
                {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          <button
            id="fp-reset-btn"
            type="submit"
            disabled={loading || !newPassword || !confirmPassword}
            className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg flex items-center justify-center gap-2 mt-1"
          >
            {loading ? (
              <>
                <span
                  className="inline-block w-4 h-4 border-2 border-border border-t-border rounded-full"
                  style={{ animation: "fp-spin 0.8s linear infinite" }}
                />
                Resetting password…
              </>
            ) : (
              "Update Password"
            )}
          </button>
        </form>
      ),
    },

    [STATUS.RESET_SUCCESS]: {
      icon: <CheckCircleIcon />,
      iconBg: "color-mix(in srgb, var(--success) 8%, transparent)",
      title: "Password reset complete!",
      subtitle:
        "Your password has been updated successfully. You can now sign in with your new credentials.",
      body: (
        <button
          id="fp-go-login"
          onClick={() => navigate("/login")}
          className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg"
        >
          Continue to Sign In
        </button>
      ),
    },

    [STATUS.RESET_ERROR]: {
      icon: <XCircleIcon />,
      iconBg: "color-mix(in srgb, var(--destructive) 8%, transparent)",
      title: "Invalid or expired link",
      subtitle:
        "This password reset link is invalid or has already expired. Please request a new link.",
      body: (
        <div className="flex flex-col gap-3">
          <button
            onClick={() => {
              navigate("/forgot-password");
              setStatus(STATUS.REQUEST);
            }}
            className="w-full bg-primary hover:bg-primary-hover active:scale-[0.98] text-primary-foreground font-semibold text-sm rounded-xl py-2.5 cursor-pointer border-none transition-all duration-200 shadow-lg"
          >
            Request New Reset Link
          </button>
          <button
            type="button"
            onClick={() => navigate("/login")}
            className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1 cursor-pointer bg-transparent border-none"
          >
            Return to sign in
          </button>
        </div>
      ),
    },
  };

  const panel = panels[status] || panels[STATUS.REQUEST];

  return (
    <PageShell>
      <style>{`
        @keyframes fp-spin { to { transform: rotate(360deg); } }
        @keyframes fp-fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .fp-card { animation: fp-fadeUp 0.45s cubic-bezier(.22,1,.36,1) both; }
      `}</style>

      <div className="min-h-screen flex flex-col font-sans relative">

        {/* Navbar */}
        <nav className="relative z-50 flex items-center justify-between px-6 md:px-8 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <button
              id="fp-back-btn"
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

        {/* Main Content */}
        <div className="relative z-50 flex flex-1 items-center justify-center px-4 py-12">
          <div className="fp-card w-full max-w-md relative">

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

              {/* Action / Form */}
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