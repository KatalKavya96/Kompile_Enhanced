import { useContext } from "react";
import { Link, useLocation } from "react-router-dom";
import { UserContext } from "../../context/UserContext";
import { isLit, navItems } from "./navItems";

// The menu on phones and tablets, where the sidebar doesn't fit.
export default function BottomBar() {
  const { user } = useContext(UserContext);
  const { pathname } = useLocation();
  return (
    <nav aria-label="Workspace" className="bottom-bar fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border bg-background xl:hidden">
      {navItems(user?.username).map((item) => {
        const { icon: Icon, label, to } = item;
        const lit = isLit(item, pathname);
        return (
          <Link
            key={label}
            to={to}
            aria-current={lit ? "page" : undefined}
            className={`flex min-w-0 flex-col items-center justify-center gap-1.5 text-[11px] font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${lit ? "text-brand" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
