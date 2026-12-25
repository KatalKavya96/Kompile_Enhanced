// Checks configuration once at startup so a bad deploy fails loudly instead
// of running with weak secrets or an open CORS policy. Returns a list of
// problems; index.js stops the server when there are any.
import { clientIsBuilt, servesClient } from "./site.js";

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
    if (servesClient(env) && !clientIsBuilt()) {
      problems.push("SERVE_CLIENT is on but the site isn't built: run npm run build in client first");
    }
    const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    if (!google && !env.RESEND_API_KEY) {
      problems.push("Nobody could sign in: set the Google keys, or RESEND_API_KEY for email sign-up");
    }
    // Resend's shared address only delivers to the owner of the Resend account.
    if (env.RESEND_API_KEY && /^$|resend\.dev|example\.com/.test(env.MAIL_FROM || "")) {
      problems.push("MAIL_FROM must use a domain you verified in Resend");
    }
  }
  return problems;
}
