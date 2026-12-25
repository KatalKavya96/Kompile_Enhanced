import { CompanySheets } from "../../components/CompanyWiseKit/CompanySheets";
import PageHeader from "../../components/PageHeader";

export default function WorkspaceCompanyKit() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Companies" />
      <CompanySheets grid />
    </div>
  );
}
