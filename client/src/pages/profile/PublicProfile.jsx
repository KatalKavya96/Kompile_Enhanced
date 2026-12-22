import Navbar from "../../components/Navbar";
import Profile from "./Profile.jsx";

// The shareable profile link, outside the workspace.
export default function PublicProfile() {
  return (
    <>
      <Navbar />
      <div className="px-4 pt-[88px] md:px-6"><Profile /></div>
    </>
  );
}
