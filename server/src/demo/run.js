// Runs all of LCC DSA on one computer with sample students. Needs no accounts
// and no database: npm run demo. Data stays in server/.demo-db between runs;
// npm run demo -- --reset starts over.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { MongoMemoryServer } from "mongodb-memory-server";

const serverDir = fileURLToPath(new URL("../..", import.meta.url));
const clientDir = fileURLToPath(new URL("../../../client", import.meta.url));
const dbPath = fileURLToPath(new URL("../../.demo-db", import.meta.url));
const port = process.env.PORT || "8000";
const url = `http://localhost:${port}`;

// Never a *Sync call: it would stop this process from reading the database's
// log, and once that pipe is full the database freezes.
async function run(title, command, args, cwd, env = {}) {
  console.log(`${title}...`);
  try {
    await promisify(execFile)(command, args, {
      cwd,
      env: { ...process.env, ...env },
      maxBuffer: 64 * 1024 * 1024,
      shell: process.platform === "win32", // npm is a .cmd file there
    });
  } catch (error) {
    console.error(error.stdout, error.stderr, error.message);
    process.exit(1);
  }
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`LCC DSA needs Node.js 22.12 or later. This is ${process.version}.`);
  process.exit(1);
}
await new Promise((resolve) => {
  const probe = createServer()
    .once("error", () => {
      console.error(`Port ${port} is in use. Stop the other program, or run: PORT=8010 npm run demo`);
      process.exit(1);
    })
    .listen(Number(port), "127.0.0.1", () => probe.close(resolve));
});

if (process.argv.includes("--reset")) rmSync(dbPath, { recursive: true, force: true });
const firstRun = !existsSync(dbPath);
mkdirSync(dbPath, { recursive: true });

if (!existsSync(`${clientDir}/node_modules`)) await run("Installing the site's packages", "npm", ["ci"], clientDir);
await run("Building the site", "npm", ["run", "build"], clientDir, { VITE_API_BASE_URL: "/api/v1" });

console.log("Starting a local database (the first run downloads it)...");
const mongo = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: "wiredTiger" } });

// Every value is set here, so a real server/.env can't leak into the demo.
Object.assign(process.env, {
  NODE_ENV: "development",
  SERVE_CLIENT: "true",
  HOST: "127.0.0.1", // the demo passwords are public, so only this computer may connect
  PORT: port,
  PUBLIC_URL: url,
  CORS_ORIGIN: url,
  CLIENT_URL: url,
  FORGOT_PASSWORD_REDIRECT_URL: `${url}/reset-password`,
  MONGO_URL: mongo.getUri("kompile-demo"),
  ACCESS_TOKEN_SECRET: "demo-access",
  ACCESS_TOKEN_EXPIRY: "15m",
  REFRESH_TOKEN_SECRET: "demo-refresh",
  REFRESH_TOKEN_EXPIRY: "7d",
  ALLOWED_EMAIL_DOMAINS: "nst.rishihood.edu.in",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  RESEND_API_KEY: "",
  CLIST_USERNAME: "",
  CLIST_API_KEY: "",
  NIGHTLY_SYNC: "off", // the sample students don't exist on LeetCode
});

if (firstRun) {
  try {
    await run("Loading practice sheets and company questions", "npm", ["run", "seed"], serverDir);
    const { addSampleStudents } = await import("./sampleData.js");
    await addSampleStudents();
  } catch (error) {
    rmSync(dbPath, { recursive: true, force: true }); // half a demo is worse than none
    throw error;
  }
}

await import("../index.js");
while (!(await fetch(`${url}/api/v1/healthcheck/ready`).then((r) => r.ok, () => false))) {
  await new Promise((resolve) => setTimeout(resolve, 200));
}
const { DEMO_PASSWORD } = await import("./sampleData.js");
console.log(`
LCC DSA is running at ${url}

  Student   demo.student@nst.rishihood.edu.in
  Admin     demo.admin@nst.rishihood.edu.in
  Password  ${DEMO_PASSWORD}

Sign in as the admin in a private window to use both at once.
If you sign up as a new student, the verification link is printed here.
Press Ctrl+C to stop.
`);
