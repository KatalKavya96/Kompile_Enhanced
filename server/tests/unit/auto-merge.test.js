import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { CHECKS, autoMerge } from "../../../scripts/auto-merge.mjs";
import { checkRegistry, reasonsToAsk } from "../../../scripts/package-changes.mjs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-26T12:00:00Z");
const daysAgo = (days) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

const tarball = (name, version) => `https://registry.npmjs.org/${name}/-/${name.split("/").pop()}-${version}.tgz`;
const pkg = (name, version, extra = {}) => ({
  version, resolved: tarball(name, version), integrity: `sha512-${name}-${version}`, dev: true, ...extra,
});
const project = (packages, manifest = {}) => ({
  manifest: { name: "app", dependencies: { express: "^5.0.0" }, devDependencies: { eslint: "^10.0.0" }, ...manifest },
  lock: { packages: { "": {}, "node_modules/express": pkg("express", "5.0.0", { dev: undefined }), ...packages } },
});
const before = project({ "node_modules/eslint": pkg("eslint", "10.1.0", { bin: { eslint: "bin/eslint.js" } }) });
const eslint = (version, extra) => ({ "node_modules/eslint": pkg("eslint", version, { bin: { eslint: "bin/eslint.js" }, ...extra }) });
const ask = (after, { folder = "server", from = before } = {}) => reasonsToAsk(folder, from, after).join("; ");

describe("which package updates need a person", () => {
  it("lets a small update of a development tool through", () => {
    expect(ask(project(eslint("10.1.1")))).toBe("");
    expect(ask(project(eslint("10.2.0"), { devDependencies: { eslint: "^10.2.0" } }))).toBe("");
  });

  it.each([
    ["a package the live site runs", project({ ...eslint("10.1.0"), "node_modules/express": pkg("express", "5.0.1", { dev: undefined }) }), "express runs on the live site"],
    ["a development tool that becomes part of the site", project(eslint("10.1.1", { dev: undefined })), "eslint runs on the live site"],
    ["a new major version", project(eslint("11.0.0")), "eslint 10.1.0 to 11.0.0 can break things"],
    ["code that runs on install", project(eslint("10.1.1", { hasInstallScript: true })), "eslint runs code when it is installed"],
    ["a command that could replace the build's", project(eslint("10.1.1", { bin: { eslint: "bin/eslint.js", vite: "x.js" } })), "eslint changes the commands it installs"],
    ["a new direct package", project(eslint("10.1.0"), { devDependencies: { eslint: "^10.0.0", other: "^1.0.0" } }), "other is a new package"],
    ["changed scripts", project(eslint("10.1.1"), { scripts: { test: "true" } }), "changes more than development tools"],
    ["a removed site package", { ...project(eslint("10.1.1")), lock: { packages: eslint("10.1.1") } }, "express is removed"],
  ])("asks about %s", (_, after, reason) => expect(ask(after)).toContain(reason));

  it("treats 0.x versions as breaking when the middle number changes", () => {
    const from = project({ "node_modules/tool": pkg("tool", "0.4.1") });
    expect(ask(project({ "node_modules/tool": pkg("tool", "0.4.2") }), { from })).toBe("");
    expect(ask(project({ "node_modules/tool": pkg("tool", "0.5.0") }), { from })).toContain("can break things");
  });

  it("asks about the tools that build the site, however deep", () => {
    const vite = (version) => ({
      "node_modules/vite": pkg("vite", "8.0.0", { dependencies: { rolldown: "^1.0.0" } }),
      "node_modules/vite/node_modules/rolldown": pkg("rolldown", version, { dependencies: { deep: "^1.0.0" } }),
      "node_modules/deep": pkg("deep", version),
    });
    const reasons = ask(project(vite("1.0.1")), { folder: "client", from: project(vite("1.0.0")) });
    expect(reasons).toContain("rolldown builds the live site");
    expect(reasons).toContain("deep builds the live site");
  });

  it("knows what builds the real site", () => {
    const real = { manifest: JSON.parse(read("client/package.json")), lock: JSON.parse(read("client/package-lock.json")) };
    const bumped = structuredClone(real);
    for (const name of ["vite", "rolldown", "@vitejs/plugin-react", "eslint"]) bumped.lock.packages[`node_modules/${name}`].integrity = "sha512-other";
    const reasons = reasonsToAsk("client", real, bumped).join("; ");
    for (const name of ["vite", "rolldown", "@vitejs/plugin-react"]) expect(reasons).toMatch(new RegExp(`${name} (builds|runs on) the live site`));
    expect(reasons).not.toContain("eslint");
  });
});

// npm's record of eslint 10.1.1, published `age` days ago.
const registry = (age, dist = {}, extra = {}) => ({
  time: { "10.1.1": daysAgo(age) },
  versions: { "10.1.1": { dist: { tarball: tarball("eslint", "10.1.1"), integrity: "sha512-eslint-10.1.1", ...dist }, ...extra } },
});
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

describe("comparing with npm's registry", () => {
  const entry = pkg("eslint", "10.1.1");
  const check = (record, over = {}) =>
    checkRegistry([{ name: "eslint", version: "10.1.1", entry: { ...entry, ...over } }], { now: NOW, fetch: async () => (record ? json(record) : json({}, 404)) });

  it("accepts a version once it is 3 days old", async () => {
    expect(await check(registry(3))).toEqual({ wrong: [], young: [] });
    expect((await check(registry(2.9))).young).toMatchObject([{ label: "eslint 10.1.1" }]);
  });
  it("treats a version without a date as too new", async () => {
    expect((await check({ ...registry(9), time: {} })).young).toHaveLength(1);
  });
  it.each([
    ["isn't on npm", null, {}],
    ["another fingerprint", registry(9, { integrity: "sha512-other" }), {}],
    ["another fingerprint", registry(9), { integrity: undefined }],
    ["another place", registry(9), { resolved: "https://evil.example/eslint.tgz" }],
    ["lockfile hides that", registry(9, {}, { hasInstallScript: true }), {}],
  ])("refuses a lockfile entry: %s", async (reason, record, over) => {
    expect((await check(record, over)).wrong.join()).toContain(reason);
  });
});

// A GitHub with one open pull request, which passes every rule unless changed.
function fakeGitHub({ pr = {}, commits, files, after = project(eslint("10.1.1")), age = 9, runs, comments = [], merge = 200 } = {}) {
  const sent = [];
  const repo = { full_name: "o/r" };
  const pull = { number: 7, user: { login: "dependabot[bot]" }, draft: false, base: { sha: "base", repo }, head: { sha: "head", repo }, ...pr };
  const fetch = async (url, { method = "GET", body } = {}) => {
    if (url.startsWith("https://registry.npmjs.org/")) return json(registry(age));
    const path = url.replace("https://api.github.com/repos/o/r", "");
    if (method !== "GET") {
      sent.push({ method, path, body: JSON.parse(body) });
      return path.endsWith("/dispatches") ? new Response(null, { status: 204 }) : json({}, path.endsWith("/merge") ? merge : 201);
    }
    if (path.startsWith("/pulls?")) return json([pull]);
    if (path === "/pulls/7") return json(pull);
    if (path.startsWith("/pulls/7/commits")) return json(commits ?? [{ author: { login: "dependabot[bot]" }, commit: { verification: { verified: true } } }]);
    if (path.startsWith("/pulls/7/files")) return json(files ?? [{ filename: "server/package-lock.json", status: "modified" }]);
    if (path.startsWith("/compare/")) return json({ merge_base_commit: { sha: "old" } });
    if (path.startsWith("/contents/")) {
      const side = path.endsWith("ref=old") ? before : after;
      return json(path.includes("package-lock") ? side.lock : side.manifest);
    }
    if (path.includes("/check-runs")) {
      const list = runs ?? CHECKS.map((name) => ({ name, conclusion: "success", app: { slug: "github-actions" } }));
      return json({ total_count: list.length, check_runs: list });
    }
    if (path.startsWith("/issues/7/comments")) return json(comments);
    throw new Error(`Unexpected ${path}`);
  };
  return { sent, run: () => autoMerge({ env: { GITHUB_REPOSITORY: "o/r", GH_TOKEN: "t" }, fetch, now: NOW, log: () => {} }) };
}
const outcome = async (options) => {
  const github = fakeGitHub(options);
  await github.run();
  return github.sent;
};

describe("merging by itself", () => {
  it("merges exactly the commit it checked, then starts the checks on main", async () => {
    expect(await outcome()).toEqual([
      { method: "PUT", path: "/pulls/7/merge", body: { sha: "head", merge_method: "merge" } },
      { method: "POST", path: "/actions/workflows/ci.yml/dispatches", body: { ref: "main" } },
    ]);
  });

  const check = (name, conclusion, slug = "github-actions") => ({ name, conclusion, app: { slug } });
  const green = CHECKS.map((name) => check(name, "success"));
  it.each([
    ["a check failed", { runs: [...green.slice(1), check(CHECKS[0], "failure")] }],
    ["a check is still running", { runs: [...green.slice(1), check(CHECKS[0], null)] }],
    ["a check is missing", { runs: green.slice(1) }],
    ["a check was skipped", { runs: [...green.slice(1), check(CHECKS[0], "skipped")] }],
    ["another app claims to be the check", { runs: [...green.slice(1), check(CHECKS[0], "success", "someone")] }],
    ["the code scan found something", { runs: [...green, check("CodeQL", "failure", "github-advanced-security")] }],
    ["the version is too new", { age: 1 }],
    ["a person opened it", { pr: { user: { login: "someone" } } }],
    ["it comes from a fork", { pr: { head: { sha: "head", repo: { full_name: "x/r" } } } }],
  ])("leaves it alone when %s", async (_, options) => expect(await outcome(options)).toEqual([]));

  it.each([
    ["someone added a commit", { commits: [{ author: { login: "someone" }, commit: { verification: { verified: true } } }] }, "Dependabot didn't make"],
    ["a commit isn't signed", { commits: [{ author: { login: "dependabot[bot]" }, commit: { verification: { verified: false } } }] }, "Dependabot didn't make"],
    ["it touches other files", { files: [{ filename: ".github/workflows/ci.yml", status: "modified" }] }, "more than the package lists"],
    ["the live site uses the package", { after: project(eslint("10.1.1", { dev: undefined })) }, "eslint runs on the live site"],
  ])("comments instead of merging when %s", async (_, options, reason) => {
    const sent = await outcome(options);
    expect(sent.map((s) => s.path)).toEqual(["/issues/7/comments"]);
    expect(sent[0].body.body).toContain(reason);
    expect(await outcome({ ...options, comments: [{ body: sent[0].body.body }] })).toEqual([]);
  });

  it("doesn't start the checks when GitHub refuses the merge", async () => {
    expect((await outcome({ merge: 409 })).map((s) => s.method)).toEqual(["PUT"]);
  });
});

describe("the settings agree with each other", () => {
  const ci = parse(read(".github/workflows/ci.yml"));
  it("requires every CI job, and only those", () => {
    expect(Object.keys(ci.jobs).sort()).toEqual([...CHECKS].sort());
    const { rules, bypass_actors: bypass } = JSON.parse(read(".github/rulesets/protect-main.json"));
    const required = rules.find((r) => r.type === "required_status_checks").parameters.required_status_checks;
    expect(required.map((c) => c.context).sort()).toEqual([...CHECKS].sort());
    expect(bypass).toEqual([]);
  });
  it("gives pull requests' own code a token that can't change the code", () => {
    expect(ci.permissions).toEqual({ contents: "read" });
    for (const job of Object.values(ci.jobs)) expect(job.permissions?.contents ?? "read").toBe("read");
  });
  it("runs only main's copy of the merge rules", () => {
    const workflow = parse(read(".github/workflows/auto-merge.yml"));
    expect(Object.keys(workflow.on).sort()).toEqual(["schedule", "workflow_dispatch", "workflow_run"]);
    const checkout = workflow.jobs["auto-merge"].steps.find((s) => s.uses?.startsWith("actions/checkout"));
    expect(checkout.with.ref).toBeUndefined();
  });
});
