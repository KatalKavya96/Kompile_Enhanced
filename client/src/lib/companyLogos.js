const files = import.meta.glob("../assets/companyLogos/*.svg", { eager: true, query: "?url", import: "default" });

// The question files spell these two names wrong, so their slugs are wrong too.
const ALIASES = { netfilx: "netflix", qualcom: "qualcomm" };

// The company's logo address, or undefined when we don't have its logo.
export function companyLogo({ slug, name }) {
  const key = slug || name.toLowerCase();
  return files[`../assets/companyLogos/${ALIASES[key] ?? key}.svg`];
}
