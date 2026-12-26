import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import PageShell from "../../components/PageShell";
import Navbar from "../../components/Navbar";
import LinkedInBar from "../../components/linkedin/LinkedInBar";
import BottomBar from "./BottomBar";
import WorkspaceSidebar from "./WorkspaceSidebar";

export default function Workspace() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <PageShell>
      <Navbar />

      <div className="flex min-h-screen pt-[72px] max-xl:flex-col">
        <WorkspaceSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <main
          className="min-w-0 flex-1 transition-all duration-300 px-12 pb-20 pt-12 text-foreground max-xl:px-8 max-xl:pb-32 max-xl:pt-8 max-sm:px-4 max-sm:pt-6 xl:ml-[var(--workspace-sidebar-width)]"
          style={{ "--workspace-sidebar-width": collapsed ? "68px" : "240px" }}
        >
          <div className="mx-auto w-full max-w-[1200px]"><Outlet /></div>
        </main>
      </div>
      <BottomBar />
      <LinkedInBar />
    </PageShell>
  );
}
