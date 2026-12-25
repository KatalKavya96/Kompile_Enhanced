// Does what Render does with render.yaml: a clean copy of the code, its build
// command, then its start command with only the settings listed there.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const repo = fileURLToPath(new URL("../../..", import.meta.url));
const offline = new URL("offline.mjs", import.meta.url).href;
const [service] = parse(readFileSync(join(repo, "render.yaml"), "utf8")).services;

// What was typed into Render by hand ("sync: false"), with stand-in values. A
// new setting of that kind fails here until it is added, which is the reminder
// to enter it in Render before merging.
const typedIn = (mongoUrl) => ({ MONGO_URL: mongoUrl, GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-google-key" });

function settings(mongoUrl) {
  const byHand = typedIn(mongoUrl);
  return Object.fromEntries(service.envVars.map(({ key, value, generateValue }) => {
    const known = value ?? (generateValue ? randomBytes(32).toString("base64") : byHand[key]);
    if (known === undefined) throw new Error(`${key} is new in render.yaml. Enter it in Render, then add it to typedIn() in ${import.meta.url}`);
    return [key, String(known)];
  }));
}

const freePort = () => new Promise((resolve) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

function run(command, { cwd, env }) {
  const child = spawn("bash", ["-c", command], { cwd, env });
  const process = { child, log: "", exit: null };
  process.done = new Promise((resolve) => child.on("close", (code) => { process.exit = { code }; resolve(code); }));
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => { process.log += text; });
  return process;
}

export async function build(mongoUrl) {
  const dir = mkdtempSync(join(tmpdir(), "release-"));
  const skip = new Set(["node_modules", "dist", ".git", ".env", ".demo-db"]);
  cpSync(repo, dir, { recursive: true, filter: (path) => !skip.has(basename(path)) });
  const hostEnv = settings(mongoUrl);
  const command = async (text) => {
    const task = run(text, { cwd: dir, env: { ...process.env, ...hostEnv } });
    if (await task.done) throw new Error(`"${text}" failed:\n${task.log.slice(-4000)}`);
  };
  await command(service.buildCommand);

  const port = await freePort();
  const url = `http://localhost:${port}`;
  return {
    url,
    nodeMajor: hostEnv.NODE_VERSION.split(".")[0],
    command,
    remove: () => rmSync(dir, { recursive: true, force: true }),
    async start() {
      const { PATH, HOME } = process.env;
      const server = run(service.startCommand, {
        cwd: dir,
        env: { PATH, HOME, ...hostEnv, PORT: String(port), RENDER_EXTERNAL_URL: url, NODE_OPTIONS: `--import ${offline}` },
      });
      const giveUp = Date.now() + 60_000;
      while (!(await fetch(url + service.healthCheckPath).then((r) => r.ok, () => false))) {
        if (server.exit || Date.now() > giveUp) {
          server.child.kill("SIGKILL");
          throw new Error(`The server didn't become healthy:\n${server.log.slice(-4000)}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      return {
        log: () => server.log,
        // The exit code; Render sends SIGTERM to the old version on each deploy.
        stop: () => { server.child.kill("SIGTERM"); return server.done; },
      };
    },
  };
}
