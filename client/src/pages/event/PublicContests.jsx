import { useContext } from "react";
import { Navigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import { UserContext } from "../../context/UserContext";
import Contest from "./Contest";

// The calendar for visitors. Signed-in people see it in the workspace, beside
// the sidebar.
export default function PublicContests() {
  const { user, isAuthLoading } = useContext(UserContext);
  if (!isAuthLoading && user?.email) return <Navigate to="/workspace/calendar" replace />;

  return (
    <div className="min-h-screen bg-background font-sans">
      <Navbar />
      <main className="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-[112px] md:px-10">
        {!isAuthLoading && <Contest />}
      </main>
    </div>
  );
}
