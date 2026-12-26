import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inspect } from "../../../scripts/private-files.mjs";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const found = (path, content = "hello") => inspect(path, Buffer.from(content)).map(({ reason }) => reason).join("; ");

// Private-looking values are put together here, or this file would be refused.
const college = `asha.k${2024}@nst.rishihood.edu.in`;
const enrollment = `24${"01099999"}`;
const long = "a1B2c3D4".repeat(5);

describe("private files check: names", () => {
  it.each([
    ".env", "server/.env", "client/.env.production", "prod.env", "server/.env.example.local",
    "marks.csv", "M1.XLSX", "server/src/seeders/data/students.csv", "server/src/seeders/data/company-sheets/marks.xlsx",
    "backup/users.json", "server/.demo-db/WiredTiger", "dump/lcc/users.bson", "lcc.archive", "db.sql.gz", "backup-26-dec.json",
    "lcc-dsa-report-2026-12-26.pdf", "lcc-dsa-progress-2026-12-26.csv", "m1-scores.json", "student-list.txt",
    "client_secret_123.json", "service-account.json", "server.key", "id_rsa", "client/public/Screenshot 2026-12-26.png",
  ])("refuses %s", (path) => expect(found(path)).not.toBe(""));

  it.each([
    "server/.env.example", "server/src/seeders/data/company-sheets/Google_Thirty_Days.csv", "server/src/config/env.js",
    "client/src/lib/scores.js", "server/src/services/reportSheet.js", "client/src/pages/admin/BatchReport.jsx", "README.md",
  ])("allows %s", (path) => expect(found(path)).toBe(""));
});

describe("private files check: contents of files with harmless names", () => {
  it.each([
    ["a college email", `const me = "${college}";`],
    ["an enrollment number", `id: ${enrollment}`],
    ["a database address", `mongodb+srv://${"kavya"}:hunter2pass@cluster0.abc.mongodb.net/lcc`],
    ["a Google client secret", `x = "GOCSPX-${long}"`],
    ["a Resend key", `re_${"AbCd1234"}_${long}`],
    ["a service account file", `{"private_key": "-----BEGIN ${"PRIVATE"} KEY-----"}`],
    ["a sign-in secret", `ACCESS_TOKEN_SECRET=${long}`],
    ["a CLIST key", `Contest_tracker_apikey=${long}`],
    ["a password hash", `$2b$10$${"a".repeat(53)}`],
    ["a sheet link", `https://docs.google.com/spreadsheets/d/${long}/edit`],
    ["one row of marks", `someone@${"gmail"}.com, Someone, 45`],
    ["a pasted table", "Name\tM1 marks\nAsha\t40\nRavi\t55\nMeera\t61\n"],
    ["a markdown table", "| Name | Score |\n|---|---|\n| Asha | 40 |\n| Ravi | 55 |\n| Meera | 61 |\n"],
    ["records of marks", JSON.stringify(["A", "B", "C", "D", "E"].map((name) => ({ name, team: 1, score: 5 })))],
    ["a database export", '{"_id":{"$oid":"1"}}\n'.repeat(3)],
  ])("refuses %s", (_, text) => expect(found("notes.md", text)).not.toBe(""));

  it("checks the files it allows by name too", () => {
    expect(found("server/.env.example", `REFRESH_TOKEN_SECRET=${long}`)).not.toBe("");
    expect(found("server/src/seeders/data/company-sheets/Google_Thirty_Days.csv", `Name,Email\nAsha,${college}`)).not.toBe("");
  });

  it("reads text saved by Excel as UTF-16", () => {
    expect(inspect("notes.txt", Buffer.from(`\ufeff${college}`, "utf16le"))).toHaveLength(1);
  });

  it("refuses renamed Excel files, unknown binaries and pictures outside the picture folders", () => {
    const png = "\x89PNG\r\n\x1a\n";
    expect(inspect("logo.svg", Buffer.from("PK\x03\x04", "latin1"))).toHaveLength(1);
    expect(inspect("data", Buffer.from([1, 0, 2]))).toHaveLength(1);
    expect(inspect("docs/page.png", Buffer.from(png, "latin1"))).toHaveLength(1);
    expect(inspect("client/public/page.png", Buffer.from(`${png}<exif>Screenshot</exif>`, "latin1"))).toHaveLength(1);
    expect(inspect("client/public/logo.png", Buffer.from(png, "latin1"))).toHaveLength(0);
  });

  it("allows placeholders, code that reads secrets and made-up students", () => {
    const text = [
      "MONGO_URL=mongodb+srv://<user>:<password>@<cluster>/lcc", "ACCESS_TOKEN_SECRET=replace_with_a_long_random_secret1",
      "const secret = process.env.ACCESS_TOKEN_SECRET;", '{ email: "asha@nst.rishihood.edu.in", enrollmentNo: "9999010001", score: 40 }',
      "const at = 1798286952;",
    ].join("\n");
    expect(found("server/src/x.js", text)).toBe("");
  });
});

describe("private files check: real commits and pushes", () => {
  let dir, work;
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", CI: "", RENDER: "" };
  for (const name of ["GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE", "GIT_PREFIX"]) delete env[name];
  const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: work, env, encoding: "utf8" });
  const write = (path, text) => {
    mkdirSync(dirname(join(work, path)), { recursive: true });
    writeFileSync(join(work, path), text);
  };
  const commit = (path, text, ...flags) => {
    write(path, text);
    git("add", "-f", path);
    const result = git("commit", "-qm", "x", ...flags);
    if (result.status) git("rm", "-qf", "--cached", path);
    return result;
  };
  const head = () => git("rev-parse", "HEAD").stdout;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "private-files-"));
    work = join(dir, "work");
    mkdirSync(work);
    execFileSync("git", ["init", "-q", "--bare", join(dir, "remote.git")], { env });
    git("init", "-qb", "main");
    git("remote", "add", "origin", join(dir, "remote.git"));
    git("commit", "-qm", "before the check", "--allow-empty");
    cpSync(join(repo, "scripts"), join(work, "scripts"), { recursive: true });
    writeFileSync(join(work, ".git/hooks/pre-commit"), "#!/bin/sh\necho own-hook >> own.log\n", { mode: 0o755 });
    for (let i = 0; i < 2; i++) execFileSync("node", ["scripts/private-files.mjs", "--install"], { cwd: work, env });
    git("add", "scripts");
    expect(git("commit", "-qm", "check").status).toBe(0);
    expect(git("push", "-q", "origin", "main").status).toBe(0);
  }, 30000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("refuses the commit, names the file and doesn't repeat the private text", () => {
    const before = head();
    const result = commit("server/notes two.md", `hi\n${college}\n`);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('"server/notes two.md" line 2');
    expect(result.stderr).not.toContain(college);
    expect(head()).toBe(before);
  });

  it("checks what was staged, not what is on disk now", () => {
    write("a.md", college);
    git("add", "a.md");
    write("a.md", "clean");
    expect(git("commit", "-qm", "x").status).not.toBe(0);
    git("rm", "-qf", "--cached", "a.md");
  });

  it("allows an ordinary commit, still runs a hook that was there before, and allows a deletion", () => {
    expect(commit("ok.md", "fine").status).toBe(0);
    expect(git("status", "--porcelain", "own.log").stdout).toContain("own.log");
    git("rm", "-q", "ok.md");
    expect(git("commit", "-qm", "x").status).toBe(0);
  });

  it("still works on a branch older than the check", () => {
    git("checkout", "-qb", "old", "main~3");
    expect(commit("marks.csv", "a,1").status).not.toBe(0);
    git("checkout", "-qf", "main");
  });

  it("refuses to push a file that was committed without the check and deleted later", () => {
    git("checkout", "-qb", "sneaky");
    expect(commit("marks.csv", "a,1", "--no-verify").status).toBe(0);
    git("rm", "-q", "marks.csv");
    expect(git("commit", "-qm", "delete it").status).toBe(0);
    const push = git("push", "origin", "sneaky");
    expect(push.status).not.toBe(0);
    expect(push.stderr).toContain('"marks.csv" (commit');
    const range = spawnSync("node", ["scripts/private-files.mjs", "--range", "main..sneaky"], { cwd: work, env });
    expect(range.status).toBe(1);
  });
});
