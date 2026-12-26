// Merges Dependabot's small security fixes for development tools once every
// check is green. Run by .github/workflows/auto-merge.yml; uses only Node.
//
// The workflow always runs the copy of this file on main, so a pull request
// can't change the rules it is judged by. Anything outside the rules is left for
// a person, and the pull request gets one comment that says why.
import { pathToFileURL } from "node:url";
import { FOLDERS, changedPackages, checkRegistry, reasonsToAsk, youngText } from "./package-changes.mjs";

const BOT = "dependabot[bot]";
const GITHUB_ACTIONS = "github-actions";
// The jobs in ci.yml. A missing one counts as not passed.
export const CHECKS = ["private-files", "packages", "code-scan", "client", "server", "release"];
const FILES = FOLDERS.flatMap((folder) => [`${folder}/package.json`, `${folder}/package-lock.json`]);
const MARKER = "<!-- auto-merge:ask -->";

export async function autoMerge({ env, fetch = globalThis.fetch, now = Date.now(), log = console.log }) {
  const repo = env.GITHUB_REPOSITORY;

  async function github(path, { method = "GET", body, raw } = {}) {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.GH_TOKEN}`,
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status} to ${method} ${path}`);
    return res.status === 204 ? null : res.json();
  }

  const at = async (file, sha) => github(`/contents/${file}?ref=${sha}`, { raw: true });

  // { ask } needs a person, { wait } may pass later, {} may merge.
  async function judge(pr) {
    const commits = await github(`/pulls/${pr.number}/commits?per_page=100`);
    // A signed commit by Dependabot can't be made by anyone else, and someone
    // with access could have added their own commit to its branch.
    if (!commits.length || !commits.every((c) => c.author?.login === BOT && c.commit.verification?.verified)) {
      return { ask: ["it has commits that Dependabot didn't make"] };
    }
    const files = await github(`/pulls/${pr.number}/files?per_page=100`);
    const other = files.filter((f) => f.status !== "modified" || !FILES.includes(f.filename));
    if (!files.length || other.length) return { ask: ["it changes more than the package lists"] };

    const { merge_base_commit: base } = await github(`/compare/${pr.base.sha}...${pr.head.sha}`);
    const reasons = [];
    const changes = [];
    for (const folder of FOLDERS) {
      if (!files.some((f) => f.filename.startsWith(`${folder}/`))) continue;
      const [before, after] = await Promise.all([base.sha, pr.head.sha].map(async (sha) => ({
        manifest: await at(`${folder}/package.json`, sha),
        lock: await at(`${folder}/package-lock.json`, sha),
      })));
      reasons.push(...reasonsToAsk(folder, before, after));
      changes.push(...changedPackages(before.lock, after.lock));
    }
    if (reasons.length) return { ask: reasons };

    const { wrong, young } = await checkRegistry(changes, { fetch, now });
    if (wrong.length) return { ask: wrong };
    if (young.length) return { wait: young.map(youngText).join("; ") };

    const { total_count: count, check_runs: runs } = await github(`/commits/${pr.head.sha}/check-runs?per_page=100`);
    if (count > runs.length) return { wait: "it has more checks than one page holds" };
    const passed = (run) => ["success", "neutral", "skipped"].includes(run.conclusion);
    const missing = CHECKS.filter((name) => !runs.some((r) => r.name === name && r.app.slug === GITHUB_ACTIONS && r.conclusion === "success"));
    const bad = runs.filter((run) => !passed(run)).map((run) => run.name);
    if (missing.length || bad.length) return { wait: `not green: ${[...new Set([...missing, ...bad])].join(", ")}` };
    return {};
  }

  async function askPerson(pr, reasons) {
    const comments = await github(`/issues/${pr.number}/comments?per_page=100`);
    if (comments.some((c) => c.body?.includes(MARKER))) return;
    const shown = reasons.slice(0, 10).map((reason) => `- ${reason}`);
    if (reasons.length > shown.length) shown.push(`- and ${reasons.length - shown.length} more`);
    await github(`/issues/${pr.number}/comments`, {
      method: "POST",
      body: { body: `This one needs you, because:\n\n${shown.join("\n")}\n\nRead the change, then press **Enable auto-merge** or **Merge** once you're happy with it.\n${MARKER}` },
    });
  }

  let merged = 0;
  for (const { number } of await github("/pulls?state=open&base=main&per_page=100")) {
    // One pull request that can't be read shouldn't stop the others.
    try {
      const pr = await github(`/pulls/${number}`);
      if (pr.user.login !== BOT || pr.head.repo?.full_name !== pr.base.repo.full_name || pr.draft) continue;
      const { ask, wait } = await judge(pr);
      if (ask) {
        log(`#${number} needs a person: ${ask.join("; ")}`);
        await askPerson(pr, ask);
      } else if (wait) {
        log(`#${number} waits: ${wait}`);
      } else {
        // `sha` makes GitHub refuse if a commit arrived after the checks above.
        await github(`/pulls/${number}/merge`, { method: "PUT", body: { sha: pr.head.sha, merge_method: "merge" } });
        merged += 1;
        log(`#${number} merged`);
      }
    } catch (error) {
      log(`::warning::#${number}: ${error.message}`);
    }
  }
  // GitHub doesn't start workflows for a merge made with a workflow's own token.
  // Without checks on main, Render wouldn't deploy it.
  if (merged) await github("/actions/workflows/ci.yml/dispatches", { method: "POST", body: { ref: "main" } });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // Never fails the run: Render counts it as a check on main, so a red one would
  // hold up a deployment that has nothing to do with it.
  autoMerge({ env: process.env }).catch((error) => console.log(`::warning::${error.message}`));
}
