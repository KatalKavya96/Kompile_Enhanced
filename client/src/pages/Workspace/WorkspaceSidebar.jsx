import React, { useContext, useEffect } from "react";
import { UserContext } from "../../context/UserContext";
import { NavLink, useLocation } from "react-router-dom";
import {
  Home,
  CalendarDays,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  BarChart2,
  Award,
  ShieldCheck,
  BookOpenCheck,
  ClipboardList,
  Target,
  Gauge,
} from "lucide-react";
import GoldRing from "../../components/juspay/GoldRing";
import { JUSPAY_PATH, driveIsOver, markOpenedToday, openedToday } from "../../lib/juspay";
import { cn } from "../../lib/utils";

const linkCls = ({ isActive }) =>
  cn(
    "flex items-center gap-3.5 w-full px-3 py-2.5 rounded-lg transition-all duration-200 group text-sm font-medium",
    isActive
      ? "bg-brand/10 text-brand"
      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
  );

// Sheets, companies and resources share the Practice entry, so it stays lit on
// all of them and on the pages inside them.
const PRACTICE_PATH = /^\/workspace\/(sheets|company-kit|resources|bookmarks)(\/|$)/;
const itemCls = (to, pathname) => ({ isActive }) =>
  linkCls({
    isActive: isActive
      || (to === "/workspace/sheets" && PRACTICE_PATH.test(pathname))
      || (to === "/workspace/scores" && pathname.startsWith("/workspace/scores/")),
  });

// Golden until the Juspay drive is over.
function JuspayRing({ to, moving, surface, children }) {
  if (to !== JUSPAY_PATH || driveIsOver()) return children;
  return (
    <GoldRing moving={moving}>
      <div className={cn("rounded-[calc(var(--radius-xl)-2px)]", surface)}>{children}</div>
    </GoldRing>
  );
}

export default function WorkspaceSidebar({ collapsed, setCollapsed }) {
  const { user } = useContext(UserContext);
  const { pathname } = useLocation();
  const onJuspay = pathname === JUSPAY_PATH;
  useEffect(() => { if (onJuspay) markOpenedToday(); }, [onJuspay]);
  const ringMoving = !onJuspay && !openedToday();

  const navItems = [
    { icon: Home, label: "Home", to: "/workspace" },
    { icon: Target, label: "Juspay OA", to: JUSPAY_PATH },
    {
      icon: BarChart2,
      label: "Profile",
      to: `/workspace/profile/${user?.username ?? ""}`,
    },
    { icon: ClipboardList, label: "Assignments", to: "/workspace/assignments" },
    { icon: CalendarDays, label: "Calendar", to: "/workspace/calendar" },
    { icon: Award, label: "Milestones", to: "/workspace/milestones" },
    { icon: Gauge, label: "Scores", to: "/workspace/scores" },
    { icon: BookOpenCheck, label: "Practice", to: "/workspace/sheets" },
    { icon: Users, label: "Leaderboard", to: "/workspace/community" },
    ...(user?.role === "admin" ? [{ icon: ShieldCheck, label: "Admin", to: "/workspace/admin" }] : []),
  ];
  return (
    <>
      <details key={pathname} className="mx-4 mt-4 rounded-xl bg-card text-foreground sm:mx-8 xl:hidden">
        <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">
          Menu
        </summary>
        <nav aria-label="Workspace" className="grid gap-1 border-t border-border p-2 sm:grid-cols-2">
          {[...navItems, { icon: Settings, label: "Settings", to: "/user_data" }].map(
            ({ icon: Icon, label, to }) => (
              <JuspayRing key={to} to={to} moving={ringMoving} surface="bg-card">
                <NavLink to={to} className={itemCls(to, pathname)} end>
                  <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              </JuspayRing>
            ),
          )}
        </nav>
      </details>
      <aside
        className={cn(
          "fixed left-0 top-[72px] h-[calc(100vh-72px)] bg-background border-r border-border hidden xl:flex flex-col z-40 transition-all duration-300",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <nav className="flex-1 space-y-1 px-3 py-8 overflow-y-auto">
          {navItems.map(({ icon: Icon, label, to }) => (
            <JuspayRing key={to} to={to} moving={ringMoving} surface="bg-background">
              <NavLink to={to} className={itemCls(to, pathname)} end>
                <Icon className="w-[18px] h-[18px] shrink-0 transition-colors" />
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            </JuspayRing>
          ))}
        </nav>

        <div className="space-y-1 p-3">
          <NavLink
            to="/user_data"
            className={linkCls}
            title={collapsed ? "Settings" : undefined}
          >
            <Settings className="w-[18px] h-[18px] shrink-0 group-hover:rotate-45 transition-transform duration-300" />
            {!collapsed && <span>Settings</span>}
          </NavLink>

          {/* Collapse toggle */}
          <button
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expand" : "Collapse"}
            className="flex items-center justify-center w-full py-2 rounded-xl text-subtle-foreground hover:text-brand hover:bg-brand/5 transition-all duration-200"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <div className="flex items-center gap-1.5 text-xs">
                <ChevronLeft className="w-4 h-4" />
                <span className="sr-only">Collapse</span>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
