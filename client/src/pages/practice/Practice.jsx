import { Bookmark } from "lucide-react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { CompanySheets } from "../../components/CompanyWiseKit/CompanySheets";
import PageHeader from "../../components/PageHeader";
import Tabs from "../../components/Tabs";
import Mysheets from "../../components/workspace/mysheets/Mysheets";
import Assignments from "../assignments/Assignments";
import Resources from "../resources/Resources";

// Each tab keeps the address it had as a page of its own, so old links work.
const TABS = [
  { id: "assignments", label: "Assignments", to: "/workspace/assignments" },
  { id: "sheets", label: "Sheets", to: "/workspace/sheets" },
  { id: "companies", label: "Companies", to: "/workspace/company-kit" },
  { id: "resources", label: "Resources", to: "/workspace/resources" },
];

// The old Resources page had its own tabs, two of which only led to other pages.
const OLD_RESOURCE_TABS = { sheets: "/workspace/sheets", company: "/workspace/company-kit" };

export default function Practice({ tab }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const movedTo = tab === "resources" && OLD_RESOURCE_TABS[params.get("tab")];
  if (movedTo) return <Navigate to={movedTo} replace />;

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Practice">
        <Link to="/workspace/bookmarks" className="flex items-center gap-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <Bookmark className="size-4" aria-hidden="true" />
          Bookmarks
        </Link>
      </PageHeader>
      <Tabs label="Practice" tabs={TABS} value={tab} onChange={(id) => navigate(TABS.find((t) => t.id === id).to)} />
      {tab === "assignments" && <Assignments />}
      {tab === "sheets" && <Mysheets />}
      {tab === "companies" && <CompanySheets grid />}
      {tab === "resources" && <Resources />}
    </div>
  );
}
