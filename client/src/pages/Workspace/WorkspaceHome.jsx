import MyWorkspace from "../../components/workspace/MyWorkspace";
import PageHeader from "../../components/PageHeader";

export default function WorkspaceHome() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Welcome to your workspace" text="Your sheets, company questions and bookmarks in one place." />
      <MyWorkspace />
    </div>
  );
}
