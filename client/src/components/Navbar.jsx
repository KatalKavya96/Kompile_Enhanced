import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { logoutUser } from "../api/auth.api";
import { useContext, useState, useEffect, useRef } from "react";
import { UserContext } from "../context/UserContext.jsx";
import {
  User,
  Settings,
  LogOut,
  ChevronDown,
  Menu,
  X,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Logo from "./Logo";
import { setEffectsEnabled, useEffectsEnabled } from "../lib/milestoneEffects";
import { useNextMilestone } from "../lib/nextMilestone";
import { ProgressAvatar, ProgressDetails, ProgressLabel } from "./milestones/NextMilestone";
import StudentName from "./milestones/StudentName";
import ThemeToggle from "./ThemeToggle";

const navLinkCls = ({ isActive }) =>
  isActive
    ? "text-brand font-semibold transition"
    : "text-foreground/85 hover:text-foreground transition";

function Navbar() {
  const { user, logout } = useContext(UserContext);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const progress = useNextMilestone(user, pathname);
  const effectsOn = useEffectsEnabled();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef(null);
  const mobileToggleRef = useRef(null);
  const mobileMenuRef = useRef(null);

  const handleLogout = async () => {
    setDropdownOpen(false);
    setMobileOpen(false);
    try {
      await logoutUser();
    } catch (err) {
      console.error("Logout API error:", err);
    } finally {
      logout();
      navigate("/login");
    }
  };

  const isLoggedIn = user && user.email;

  const displayName = user?.firstName ? `${user.firstName} ${user.lastName}` : user?.name || "User";

  const initials = (() => {
    if (user?.firstName && user?.lastName)
      return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
    if (user?.name) return user.name.slice(0, 2).toUpperCase();
    if (user?.email) return user.email[0].toUpperCase();
    return "U";
  })();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target) &&
          !mobileToggleRef.current?.contains(e.target)) {
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const menuItems = [
    {
      icon: User,
      label: "Profile",
      to: `/workspace/profile/${user?.username ?? ""}`,
    },
    { icon: Settings, label: "Settings", to: "/user_data" },
    ...(user?.role === "admin" ? [{ icon: ShieldCheck, label: "Admin", to: "/workspace/admin" }] : []),
  ];

  // Only students with a milestone have effects to switch off.
  const effectsSwitch = user?.milestone > 0 && (
    <button
      role="switch"
      aria-checked={effectsOn}
      onClick={() => setEffectsEnabled(!effectsOn)}
      className="flex items-center gap-3 w-full px-4 max-lg:px-3 py-2.5 text-sm text-foreground/85 hover:text-foreground hover:bg-foreground/5 max-lg:rounded-lg transition-all cursor-pointer"
    >
      <Sparkles className="w-4 h-4 text-subtle-foreground" />
      Milestone effects
      <span className="ml-auto text-xs font-semibold text-brand">{effectsOn ? "On" : "Off"}</span>
    </button>
  );

  const navLinks = [
    { label: "Workspace", to: "/workspace" },
    // Signed-in people have the calendar in the sidebar.
    ...(isLoggedIn ? [] : [{ label: "Contests", to: "/events" }]),
  ];

  return (
    <nav className="fixed top-0 left-0 w-full bg-background/80 backdrop-blur-md border-b border-border px-6 max-sm:px-3 py-3 flex items-center justify-between h-18 z-50">
      <Link to="/" className="flex items-center gap-2 box-border">
        <Logo className="text-[26px] max-sm:text-2xl" />
      </Link>

      {/* Desktop nav */}
      <div className="hidden lg:flex items-center gap-8 text-sm">
        {navLinks.map(({ label, to }) => (
          <NavLink key={to} to={to} className={navLinkCls}>
            {label}
          </NavLink>
        ))}

        <ThemeToggle />
        {isLoggedIn ? (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-label="Account menu"
              aria-expanded={dropdownOpen}
              className="flex items-center gap-2 px-2 py-1 rounded-full hover:bg-foreground/5 transition-all duration-200 group cursor-pointer"
            >
              <ProgressLabel progress={progress} />
              <ProgressAvatar initials={initials} progress={progress} />
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground group-hover:text-foreground transition-all duration-200 ${dropdownOpen ? "rotate-180" : ""}`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-card border border-border rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 py-3 border-b border-border">
                  <p className="text-foreground text-sm font-semibold truncate">
                    <StudentName name={displayName} level={user.milestone} admin={user.role === "admin"} />
                  </p>
                  <p className="text-subtle-foreground text-xs truncate mt-0.5">
                    {user.email}
                  </p>
                </div>

                {progress?.next && (
                  <div className="border-b border-border">
                    <ProgressDetails progress={progress} onOpen={() => setDropdownOpen(false)} />
                  </div>
                )}

                <div className="py-1">
                  {menuItems.map(({ icon: Icon, label, to }) => (
                    <button
                      key={to}
                      onClick={() => {
                        setDropdownOpen(false);
                        navigate(to);
                      }}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-foreground/85 hover:text-foreground hover:bg-foreground/5 transition-all duration-150 group"
                    >
                      <Icon className="w-4 h-4 text-subtle-foreground group-hover:text-brand transition-colors duration-150" />
                      {label}
                    </button>
                  ))}
                  {effectsSwitch}
                </div>

                <div className="border-t border-border py-1">
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-destructive hover:text-destructive hover:bg-destructive/5 transition-all duration-150 group"
                  >
                    <LogOut className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-150" />
                    Log Out
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <Link
            to="/login"
            className="px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-all duration-200 shadow-md"
          >
            Login
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2 lg:hidden">
        {isLoggedIn && progress && (
          <Link to="/workspace/milestones" aria-label={progress.percent == null ? "Milestones" : `Milestones, ${progress.percent}% to M${progress.next.level}`} className="flex items-center gap-1.5">
            <ProgressLabel progress={progress} className="max-sm:hidden" />
            <ProgressAvatar initials={initials} progress={progress} compact />
          </Link>
        )}
        <ThemeToggle className="size-11" />
        {/* Hamburger button — mobile only */}
      <button
        ref={mobileToggleRef}
        className="flex items-center justify-center size-11 rounded-lg text-foreground/85 hover:bg-foreground/5 hover:text-foreground transition-all"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-label="Toggle menu"
        aria-expanded={mobileOpen}
      >
        {mobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          ref={mobileMenuRef}
          className="lg:hidden absolute top-full left-0 w-full bg-background/95 backdrop-blur-md border-b border-border shadow-2xl flex max-h-[calc(100dvh-72px)] flex-col overflow-y-auto px-6 py-4 gap-1 z-40"
          style={{ animation: "slideDownMobile 0.2s ease" }}
        >
          <style>{`
            @keyframes slideDownMobile {
              from { opacity: 0; transform: translateY(-8px); }
              to   { opacity: 1; transform: translateY(0); }
            }
          `}</style>

          {navLinks.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? "text-brand bg-brand/8"
                    : "text-foreground/85 hover:text-foreground hover:bg-foreground/5"
                }`
              }
            >
              {label}
            </NavLink>
          ))}

          <div className="my-2 border-t border-border" />

          {isLoggedIn ? (
            <>
              <div className="flex items-center gap-3 px-3 py-2">
                <ProgressAvatar initials={initials} progress={progress} />
                <div className="min-w-0">
                  <p className="text-foreground text-sm font-semibold truncate">
                    <StudentName name={displayName} level={user.milestone} admin={user.role === "admin"} />
                  </p>
                  <p className="text-subtle-foreground text-xs truncate">{user.email}</p>
                </div>
              </div>
              <ProgressDetails progress={progress} onOpen={() => setMobileOpen(false)} />

              {menuItems.map(({ icon: Icon, label, to }) => (
                <button
                  key={to}
                  onClick={() => {
                    setMobileOpen(false);
                    navigate(to);
                  }}
                  className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-foreground/85 hover:text-foreground hover:bg-foreground/5 rounded-lg transition-all group"
                >
                  <Icon className="w-4 h-4 text-subtle-foreground group-hover:text-brand transition-colors" />
                  {label}
                </button>
              ))}
              {effectsSwitch}

              <button
                onClick={handleLogout}
                className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-destructive hover:text-destructive hover:bg-destructive/5 rounded-lg transition-all mt-1 group"
              >
                <LogOut className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                Log Out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="mt-1 w-full text-center px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-all shadow-md"
            >
              Login
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}

export default Navbar;
