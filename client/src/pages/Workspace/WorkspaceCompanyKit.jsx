import { CompanySheets } from "../../components/CompanyWiseKit/CompanySheets";
import PageHeader from "../../components/PageHeader";

export default function WorkspaceCompanyKit() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Company-wise questions" text="Practise what each company has asked before." />
      <CompanySheets grid />
    </div>
  );
}
