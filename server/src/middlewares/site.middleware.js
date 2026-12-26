import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import express from "express";
import helmet from "helmet";
import { CLIENT_DIST } from "../config/site.js";
import { remember } from "../utils/remember.js";

// What the site may load: its own files, plus pictures from any https site
// because profile photos come from Google and LeetCode.
const siteHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "https:", "data:", "blob:"],
      fontSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  // Verifying LeetCode opens it in a new tab and closes that tab afterwards. The
  // stricter default would cut our page off from the tab it opened.
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  xFrameOptions: { action: "deny" },
});

const HASHED = /-[\w-]{8}\.(js|css)$/;

// The site's code, zipped once and then sent from memory. Zipping the same files
// again for every new visitor took a large part of a small server's time.
function zippedAssets(dir) {
  const zipped = remember(async (name) => promisify(gzip)(await readFile(join(dir, name)), { level: 9 }), Infinity);
  return async (req, res, next) => {
    const name = req.path.slice(1);
    const wanted = req.method === "GET" && /^[\w.-]+$/.test(name) && HASHED.test(name) && req.acceptsEncodings("gzip");
    const body = wanted && (await zipped(name).catch(() => null));
    if (!body) return next();
    res.set({ "Cache-Control": "public, max-age=31536000, immutable", "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
    return res.type(extname(name)).send(body);
  };
}

// Serves the built site for everything outside /api.
export function serveSite(dist = CLIENT_DIST) {
  const router = express.Router();
  router.use((req, res, next) => (/^\/api(\/|$)/i.test(req.path) ? next("router") : next()));
  router.use(siteHeaders);
  router.use((req, res, next) => {
    res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  // Vite puts a hash of the content in these names, so they never change.
  router.use("/assets", zippedAssets(join(dist, "assets")));
  router.use("/assets", express.static(join(dist, "assets"), {
    index: false,
    setHeaders: (res, path) =>
      res.set("Cache-Control", HASHED.test(path) ? "public, max-age=31536000, immutable" : "public, max-age=86400"),
  }));
  router.use("/assets", (req, res) => res.status(404).type("text").send("Not found"));
  router.use(express.static(dist, { index: false, maxAge: "1h" }));
  // Any other address is a page of the app; React Router picks which.
  router.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    res.set("Cache-Control", "no-cache");
    res.sendFile("index.html", { root: dist });
  });
  return router;
}
