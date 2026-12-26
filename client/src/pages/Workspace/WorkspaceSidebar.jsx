import { useContext, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, Settings, ShieldCheck, Target } from "lucide-react";
import EventRing from "../../components/EventRing";
import { UserContext } from "../../context/UserContext";
import { JUSPAY_PATH, driveIsOver, markOpenedToday, openedToday } from "../../lib/juspay";
import { cn } from "../../lib/utils";
import { isLit, navItems } from "./navItems";

function Item({ icon: Icon, label, to, lit = false, collapsed, className }) {
  return (
    <Link
      to={to}
      aria-current={lit ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
        lit ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
        className,
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
    </Link>
  );
}

export default function WorkspaceSidebar({ collapsed, setCollapsed }) {
  const { user } = useContext(UserContext);
  const { pathname } = useLocation();
  const onJuspay = pathname === JUSPAY_PATH;
  useEffect(() => { if (onJuspay) markOpenedToday(); }, [onJuspay]);

  const [home, ...others] = navItems(user?.username);
  const item = (entry) => <Item key={entry.label} {...entry} lit={isLit(entry, pathname)} collapsed={collapsed} />;

  return (
    <aside
      className={cn(
        "fixed left-0 top-[72px] z-40 hidden h-[calc(100vh-72px)] flex-col border-r border-border bg-background transition-[width] duration-200 ease-out motion-reduce:transition-none xl:flex",
        collapsed ? "w-[68px]" : "w-60",
      )}
    >
      <nav aria-label="Workspace" className="flex-1 space-y-1 overflow-y-auto px-3 py-8">
        {item(home)}
        {/* Golden until the drive is over. After that it is a tab in Practice. */}
        {!driveIsOver() && (
          <EventRing moving={!onJuspay && !openedToday()}>
            <div className="rounded-[calc(var(--radius-xl)-2px)] bg-background">
              <Item icon={Target} label="Juspay OA" to={JUSPAY_PATH} lit={onJuspay} collapsed={collapsed} />
            </div>
          </EventRing>
        )}
        {others.map(item)}
        {user?.role === "admin" && <Item icon={ShieldCheck} label="Admin" to="/workspace/admin" lit={pathname === "/workspace/admin"} collapsed={collapsed} />}
      </nav>

      <div className="space-y-1 p-3">
        <Item icon={Settings} label="Settings" to="/user_data" collapsed={collapsed} />
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand the menu" : "Collapse the menu"}
          title={collapsed ? "Expand" : "Collapse"}
          className="flex w-full cursor-pointer items-center justify-center rounded-xl py-2 text-subtle-foreground transition-colors hover:bg-brand/5 hover:text-brand"
        >
          {collapsed ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronLeft className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </aside>
  );
}
