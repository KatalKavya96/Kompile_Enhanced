const files = import.meta.glob("../assets/companyLogos/*.svg", { eager: true, query: "?url", import: "default" });

// Names come from the question files' names, which spell these ones wrong. The
// slugs keep the old spelling, because page addresses and imports use them.
const NAMES = { netfilx: "Netflix", qualcom: "Qualcomm", tcs: "TCS", goldmansachs: "Goldman Sachs" };

export const companyName = ({ slug, name }) => NAMES[slug] ?? name;

// The company's logo address, or undefined when we don't have its logo.
export function companyLogo(company) {
  const key = companyName(company).toLowerCase().replace(/[^a-z0-9]/g, "");
  return files[`../assets/companyLogos/${key}.svg`];
}
