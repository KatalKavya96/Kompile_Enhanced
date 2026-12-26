import { useLayoutEffect, useRef, useState } from "react";
import { Outlet } from "react-router-dom";
import PageShell from "../../components/PageShell";
import Navbar from "../../components/Navbar";
import LinkedInBar from "../../components/linkedin/LinkedInBar";
import BottomBar from "./BottomBar";
import WorkspaceSidebar from "./WorkspaceSidebar";
import { prefersLessMotion } from "../../lib/milestoneEffects";

const SIDEBAR = { open: 240, collapsed: 68 }; // pixels

export default function Workspace() {
  const [collapsed, setCollapsed] = useState(false);
  const page = useRef(null);
  const wasCollapsed = useRef(collapsed);

  // The page takes its new width once and then slides into place. Changing the
  // width bit by bit would lay out and redraw the whole page on every frame.
  useLayoutEffect(() => {
    if (wasCollapsed.current === collapsed) return;
    wasCollapsed.current = collapsed;
    if (prefersLessMotion() || !window.matchMedia("(min-width: 80rem)").matches) return;
    const from = (SIDEBAR.open - SIDEBAR.collapsed) * (collapsed ? 1 : -1);
    const slide = page.current.animate(
      [{ transform: `translateX(${from}px)` }, { transform: "none" }],
      { duration: 200, easing: "ease-out" },
    );
    return () => slide.cancel();
  }, [collapsed]);

  return (
    <PageShell>
      <Navbar />

      <div className="flex min-h-screen overflow-x-clip pt-[72px] max-xl:flex-col">
        <WorkspaceSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <main
          ref={page}
          className="min-w-0 flex-1 px-12 pb-20 pt-12 text-foreground max-xl:px-8 max-xl:pb-32 max-xl:pt-8 max-sm:px-4 max-sm:pt-6 xl:ml-[var(--workspace-sidebar-width)]"
          style={{ "--workspace-sidebar-width": `${collapsed ? SIDEBAR.collapsed : SIDEBAR.open}px` }}
        >
          <div className="mx-auto w-full max-w-[1200px]"><Outlet /></div>
        </main>
      </div>
      <BottomBar />
      <LinkedInBar />
    </PageShell>
  );
}
