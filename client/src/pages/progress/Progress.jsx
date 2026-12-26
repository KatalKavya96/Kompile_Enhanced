import { useNavigate } from "react-router-dom";
import PageHeader from "../../components/PageHeader";
import Tabs from "../../components/Tabs";
import Milestones from "../milestones/Milestones";
import Scores from "../scores/Scores";

// Each tab keeps the address it had as a page of its own, so old links work.
const TABS = [
  { id: "milestones", label: "Milestones", to: "/workspace/milestones" },
  { id: "scores", label: "Scores", to: "/workspace/scores" },
];

export default function Progress({ tab }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Progress" />
      <Tabs label="Progress" tabs={TABS} value={tab} onChange={(id) => navigate(TABS.find((t) => t.id === id).to)} />
      {tab === "milestones" ? <Milestones /> : <Scores />}
    </div>
  );
}
