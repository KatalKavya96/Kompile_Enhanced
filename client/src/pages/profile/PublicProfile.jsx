import Navbar from "../../components/Navbar";
import Profile from "./Profile.jsx";

// The shareable profile link, outside the workspace.
export default function PublicProfile() {
  return (
    <>
      <Navbar />
      <div className="px-4 pb-16 pt-[112px] md:px-10"><Profile /></div>
    </>
  );
}
