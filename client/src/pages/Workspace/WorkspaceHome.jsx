import { useContext, useState } from "react";
import Announcements from "../../components/Announcements";
import TodayCard from "../../components/assignments/TodayCard";
import JuspayCard from "../../components/juspay/JuspayCard";
import MyWorkspace from "../../components/workspace/MyWorkspace";
import PageHeader from "../../components/PageHeader";
import { UserContext } from "../../context/UserContext";

export default function WorkspaceHome() {
  const { user } = useContext(UserContext);
  const [solvedVersion, setSolvedVersion] = useState(0);
  const firstName = user.fullname?.split(" ")[0];
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={firstName ? `Hi, ${firstName}` : "Home"} />
      <Announcements />
      <JuspayCard version={solvedVersion} />
      <TodayCard onChange={() => setSolvedVersion((v) => v + 1)} />
      <MyWorkspace />
    </div>
  );
}
