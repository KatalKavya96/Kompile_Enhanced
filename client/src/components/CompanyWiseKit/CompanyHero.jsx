import PageHeader from "../PageHeader";
import { companyName } from "../../lib/companies";

export function CompanyHero({ company }) {
  if (!company) return null;
  return (
    <PageHeader
      title={companyName(company)}
      text={`${company.solvedCount ?? 0} of ${company.totalQuestions ?? 0} solved`}
    />
  );
}
