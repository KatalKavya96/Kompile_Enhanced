import PageHeader from "../PageHeader";

export function CompanyHero({ company }) {
  if (!company) return null;
  return (
    <PageHeader
      title={company.name}
      text={`${company.solvedCount ?? 0} of ${company.totalQuestions ?? 0} solved`}
    />
  );
}
