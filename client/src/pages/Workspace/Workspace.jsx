import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import PageShell from "../../components/PageShell";
import Navbar from "../../components/Navbar";
import WorkspaceSidebar from "./WorkspaceSidebar";

export default function Workspace() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <PageShell>
      <Navbar />

      <div className="flex min-h-screen pt-[72px] max-xl:flex-col">
        <WorkspaceSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <main
          className="min-w-0 flex-1 transition-all duration-300 p-8 text-foreground max-xl:p-5 max-sm:p-3 xl:ml-[var(--workspace-sidebar-width)]"
          style={{ "--workspace-sidebar-width": collapsed ? "68px" : "240px" }}
        >
          <Outlet />
        </main>
      </div>
    </PageShell>
  );
}
