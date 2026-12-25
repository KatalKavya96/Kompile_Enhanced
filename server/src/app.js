import "./config/load-env.js";
import crypto from "crypto";

import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { apiLimiter, rejectMongoOperators } from "./middlewares/security.middleware.js";
import { ApiError } from "./utils/api-error.js";
import passport from "./config/passport.js";
import healthCheckRouter from "./routes/healthcheck.routes.js";
import authRouter from "./routes/auth.routes.js";
import userRouter from "./routes/user.routes.js";
import platformRouter from "./routes/platform.routes.js";
import sheetsRouter from "./routes/sheets.route.js";
import roomRoutes from "./routes/room.routes.js";
import leaderboardRoutes from "./routes/leaderboard.routes.js";
import companyRouter from "./routes/company.routes.js";
import contestEventRouter from "./routes/contestEvent.routes.js";
import { milestoneRouter, adminMilestoneRouter } from "./routes/milestone.routes.js";
import adminRouter from "./routes/admin.routes.js";
import assignmentRouter from "./routes/assignment.routes.js";
import announcementRouter from "./routes/announcement.routes.js";
import resourceRouter from "./routes/resource.routes.js";
import { servesClient } from "./config/site.js";
import { serveSite } from "./middlewares/site.middleware.js";

let app = express();

// A request id ties a student's error report to the server log line.
app.use((req, res, next) => {
  const incoming = req.get("x-request-id");
  req.id = incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set("X-Request-Id", req.id);
  next();
});

// How many proxies sit between the internet and this server. Rate limits need
// the student's real address, not the proxy's; the admin Setup tab shows it.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 1));
app.disable("x-powered-by");
app.use(compression());
if (servesClient()) app.use(serveSite());
app.use(helmet());

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim().replace(/\/$/, ""))
  : ["http://localhost:5173", "http://localhost:3000"];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
        return callback(null, true);
      }
      const err = new Error("This site isn't allowed to call the API");
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
    methods: ["GET", "PUT", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser());
app.use(rejectMongoOperators);
app.use("/api/v1", apiLimiter);
app.use(passport.initialize());

// Routes
app.use("/api/v1/healthcheck", healthCheckRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/platforms", platformRouter);
app.use("/api/v1/sheets", sheetsRouter);
app.use("/api/v1/rooms", roomRoutes);
app.use("/api/v1/leaderboard", leaderboardRoutes);
app.use("/api/v1/companies", companyRouter);
app.use("/api/v1/events", contestEventRouter);
app.use("/api/v1/milestones", milestoneRouter);
app.use("/api/v1/admin/milestones", adminMilestoneRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/resources", resourceRouter);
app.use("/api/v1/assignments", assignmentRouter);
app.use("/api/v1/announcements", announcementRouter);

app.get("/", (req, res) => {
  res.send("welcome to LCC DSA");
});

// Global error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Input that got past the validators but that the database refused is the
  // caller's mistake, not a server fault.
  if (err.name === "ValidationError" || err.name === "CastError") {
    err = new ApiError(400, "Some of the information sent isn't valid");
  } else if (err.code === 11000 || err.name === "VersionError") {
    err = new ApiError(409, "That was already taken or just changed. Refresh and try again.");
  }
  const raw = Number(err.statusCode || err.status);
  const statusCode = raw >= 400 && raw < 600 ? raw : 500;
  res.set("Cache-Control", "no-store"); // a cached route's lifetime is for good answers only
  if (statusCode >= 500) {
    console.error(`[${req.id}] ${req.method} ${req.originalUrl}`, err);
    return res.status(statusCode).json({
      success: false,
      message: "Internal Server Error",
      requestId: req.id,
      errors: [],
    });
  }
  return res.status(statusCode).json({
    success: false,
    message: err.message || "Request failed",
    ...(err.code && typeof err.code === "string" ? { code: err.code } : {}),
    errors: err.errors || [],
  });
});

export default app;
