import PageHeader from "../PageHeader";

export function CompanyHero({ company, children }) {
  if (!company) return null;
  return (
    <PageHeader
      title={<>{company.name} <span className="text-brand">Interview Kit</span></>}
      text={company.description || `Get interview-ready for ${company.name} with this dedicated sheet of DSA problems.`}
    >
      {children}
    </PageHeader>
  );
}
