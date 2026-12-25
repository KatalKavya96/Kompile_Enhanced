import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const CLIENT_DIST = fileURLToPath(new URL("../../../client/dist", import.meta.url));

// With SERVE_CLIENT=true this server also serves the built site, so the site
// and the API share one address. Browsers then treat the sign-in cookies as
// first-party; on two different domains, Safari blocks them.
export const servesClient = (env = process.env) => env.SERVE_CLIENT === "true";
export const clientIsBuilt = () => existsSync(join(CLIENT_DIST, "index.html"));
