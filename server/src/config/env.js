// Checks configuration once at startup so a bad deploy fails loudly instead
// of running with weak secrets or an open CORS policy. Returns a list of
// problems; index.js stops the server when there are any.
const MIN_SECRET_LENGTH = 32;

export function checkEnv(env = process.env) {
  const problems = [];
  const prod = env.NODE_ENV === "production";

  for (const key of ["MONGO_URL", "ACCESS_TOKEN_SECRET", "REFRESH_TOKEN_SECRET", "ACCESS_TOKEN_EXPIRY", "REFRESH_TOKEN_EXPIRY"]) {
    if (!env[key] || !String(env[key]).trim()) problems.push(`${key} is not set`);
  }

  if (prod) {
    for (const key of ["ACCESS_TOKEN_SECRET", "REFRESH_TOKEN_SECRET"]) {
      const v = env[key] || "";
      if (v.length < MIN_SECRET_LENGTH) problems.push(`${key} must be at least ${MIN_SECRET_LENGTH} characters in production`);
      if (/replace_with|changeme|secret$/i.test(v)) problems.push(`${key} still looks like the example value`);
    }
    if (env.ACCESS_TOKEN_SECRET && env.ACCESS_TOKEN_SECRET === env.REFRESH_TOKEN_SECRET) {
      problems.push("ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different");
    }
    const origins = (env.CORS_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean);
    if (!origins.length) problems.push("CORS_ORIGIN must list the site's address in production");
    // Cookies are sent with credentials, so a wildcard would let any site
    // make signed-in requests on a student's behalf.
    if (origins.includes("*")) problems.push("CORS_ORIGIN can't be * in production");
    if (origins.some((o) => o.startsWith("http://") && !o.includes("localhost"))) {
      problems.push("CORS_ORIGIN should use https in production");
    }
  }
  return problems;
}
