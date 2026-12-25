import { join } from "node:path";
import express from "express";
import helmet from "helmet";
import { CLIENT_DIST } from "../config/site.js";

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
  xFrameOptions: { action: "deny" },
});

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
  router.use("/assets", express.static(join(dist, "assets"), {
    index: false,
    setHeaders: (res, path) =>
      res.set("Cache-Control", /-[\w-]{8}\.(js|css)$/.test(path) ? "public, max-age=31536000, immutable" : "public, max-age=86400"),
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
