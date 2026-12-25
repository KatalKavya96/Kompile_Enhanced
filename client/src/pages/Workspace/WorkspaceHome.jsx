import { useContext } from "react";
import Announcements from "../../components/Announcements";
import JuspayCard from "../../components/juspay/JuspayCard";
import MyWorkspace from "../../components/workspace/MyWorkspace";
import PageHeader from "../../components/PageHeader";
import { UserContext } from "../../context/UserContext";

export default function WorkspaceHome() {
  const { user } = useContext(UserContext);
  const firstName = user.fullname?.split(" ")[0];
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={firstName ? `Hi, ${firstName}` : "Home"} />
      <Announcements />
      <JuspayCard />
      <MyWorkspace />
    </div>
  );
}
