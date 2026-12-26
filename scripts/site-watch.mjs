// Watches the live site from GitHub and alerts the repository owner when it is
// broken. Run by .github/workflows/site-watch.yml; uses only Node.
//
// An alert is a GitHub issue, which GitHub emails to the person it is assigned
// to. Each problem has at most one open issue, closed when the problem is gone.
// Issues and logs are public: never put student data in them.
import { pathToFileURL } from "node:url";

const MINUTE = 60_000;
// The free server needs about a minute to wake, and a restart or a deployment
// can take a few more. Only a site that stays silent this long is down.
const PATIENCE_MS = 10 * MINUTE;
const KNOWN_DOWN_PATIENCE_MS = 3 * MINUTE;
const RETRY_MS = 20_000;
// A nightly update that was missed starts a minute after the server wakes.
const CATCH_UP_MS = 3 * MINUTE;
// CI and the deployment together take about ten minutes.
const DEPLOY_WITHIN_MS = 60 * MINUTE;

// A failed sign-in or privacy check is repeated before anyone is alerted.
const TRIES = 3;
const RETRY_CHECK_MS = 30_000;

// Addresses that hold marks, emails or other private details. Nobody may read
// them without signing in. A test checks that each one still exists.
export const PRIVATE_ADDRESSES = [
  "/admin/overview",
  "/admin/students",
  "/admin/students/export",
  "/admin/students/not-joined",
  "/admin/students/needs-help",
  "/admin/students/drop-off",
  "/admin/access",
  "/admin/report",
  "/admin/report.pdf",
  "/admin/report.xlsx",
  "/admin/assignments",
  "/admin/setup",
  "/admin/audit",
  "/admin/milestones/events",
  "/milestones/me",
  "/milestones/me/scores",
  "/leaderboard/pod",
  "/users/get-basic-info",
  "/auth/current-user",
];
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
// Says "I am an admin" without the server's signature.
const FORGED_TOKEN = `${part({ alg: "none", typ: "JWT" })}.${part({ _id: "64b000000000000000000001", role: "admin", sv: 0 })}.`;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const marker = (key) => `<!-- site-watch:${key} -->`;

export async function siteWatch({ env, fetch = globalThis.fetch, sleep = wait, now = Date.now, log = console.log }) {
  const site = env.SITE_URL;
  const repo = env.GITHUB_REPOSITORY;
  const repoUrl = `https://github.com/${repo}`;

  // GitHub itself has short failures; three tries keep those from failing the run.
  async function github(path, { method = "GET", body } = {}) {
    for (let attempt = 1; ; attempt += 1) {
      let problem;
      try {
        const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
          method,
          headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json" },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.ok) return await res.json();
        problem = `GitHub answered ${res.status} to ${method} ${path}`;
        if (res.status < 500 && res.status !== 429) attempt = 3;
      } catch (error) {
        problem = `GitHub didn't answer ${method} ${path}: ${error.message}`;
      }
      if (attempt >= 3) throw new Error(problem);
      await sleep(5_000 * attempt);
    }
  }

  const openIssues = (await github("/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100")).filter((i) => !i.pull_request);
  const existing = (key) => openIssues.find((issue) => issue.body?.includes(marker(key)));

  async function alert(key, { title, text }) {
    if (existing(key)) return log(`Still broken: ${title}`);
    log(`Alert: ${title}`);
    const issue = await github("/issues", {
      method: "POST",
      body: {
        title,
        body: `${text}\n\nLeave this open. It closes by itself once the problem is gone.\n${marker(key)}`,
        assignees: [env.GITHUB_REPOSITORY_OWNER],
      },
    });
    openIssues.push(issue);
  }

  async function resolve(key, text) {
    const issue = existing(key);
    if (!issue) return;
    await github(`/issues/${issue.number}/comments`, { method: "POST", body: { body: text } });
    await github(`/issues/${issue.number}`, { method: "PATCH", body: { state: "closed" } });
    log(`Fixed: ${issue.title}`);
  }

  // null when the site works, otherwise what is wrong.
  async function lookAtSite() {
    try {
      const ready = await fetch(`${site}/api/v1/healthcheck/ready`, { signal: AbortSignal.timeout(100_000) });
      // Render's own "waking up" page also answers, so the answer itself is read.
      const answer = await ready.json().catch(() => null);
      if (answer?.data?.db === false) return "database";
      if (!ready.ok || answer?.data?.db !== true) return `status ${ready.status}`;
      const page = await fetch(`${site}/`, { signal: AbortSignal.timeout(30_000) });
      return page.ok && (await page.text()).includes('id="root"') ? null : `home page, status ${page.status}`;
    } catch {
      return "no answer";
    }
  }

  async function siteProblem() {
    const giveUp = now() + (existing("down") ? KNOWN_DOWN_PATIENCE_MS : PATIENCE_MS);
    for (;;) {
      const problem = await lookAtSite();
      if (!problem || now() >= giveUp) return problem;
      log(`Not working yet (${problem})`);
      await sleep(RETRY_MS);
    }
  }

  const internetWorks = () =>
    fetch("https://www.google.com/generate_204", { signal: AbortSignal.timeout(20_000) }).then((r) => r.ok, () => false);

  async function checkSite() {
    const problem = await siteProblem();
    if (!problem) {
      await resolve("down", "The site is working again.");
      return true;
    }
    if (!(await internetWorks())) throw new Error("This GitHub machine has no internet, so the site couldn't be checked");
    await alert("down", problem === "database"
      ? {
          title: "LCC DSA can't reach its database",
          text: `The server runs but its database didn't answer, so nobody can sign in or load a page.\n\n1. Open [Atlas](https://cloud.mongodb.com) and check that the cluster is running and not paused.\n2. Under Network Access, check that the server's addresses are still allowed.\n3. If you changed the database password, update \`MONGO_URL\` in [Render](https://dashboard.render.com).`,
        }
      : {
          title: "LCC DSA is down",
          text: `${site} didn't work for several minutes in a row (${problem}). This isn't the free server waking up, which takes about a minute.\n\n1. Open [Render](https://dashboard.render.com), then lcc-dsa. If it says suspended, the free hours for this month are used up.\n2. Otherwise read Logs for the last error.\n3. If it broke right after a merge, open Events and roll back to the version before.`,
        });
    return false;
  }

  async function checkNightly() {
    const giveUp = now() + CATCH_UP_MS;
    let state;
    for (;;) {
      const res = await fetch(`${site}/api/v1/healthcheck/nightly`, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
      state = res?.ok ? (await res.json().catch(() => null))?.data?.state : undefined;
      if ((state !== "late" && state !== undefined) || now() >= giveUp) break;
      await sleep(RETRY_MS);
    }
    log(`Nightly update: ${state ?? "no answer"}`);
    if (state === "ok") return resolve("nightly", "The nightly update finished normally again.");
    const setup = `The Setup page shows the last run: ${site}/workspace/admin. The reason is under Logs in [Render](https://dashboard.render.com).`;
    if (state === "late") {
      return alert("nightly", {
        title: "The nightly LeetCode update hasn't finished",
        text: `No update has finished in the last 36 hours, although missed ones are retried every 30 minutes. Students' solved counts and ratings are getting old. Nothing is lost: it catches up once it runs.\n\n${setup}`,
      });
    }
    if (state === "failing") {
      return alert("nightly", {
        title: "The nightly LeetCode update is failing",
        text: `The last update ran but couldn't read many of the students' LeetCode profiles. LeetCode may have changed something.\n\n${setup}`,
      });
    }
    // "running", or no answer: too early to tell, so nothing opens or closes.
  }

  // Runs `look` until it finds nothing or has found a problem three times.
  // "unknown" means it couldn't tell, so nothing opens or closes.
  async function confirmed(look) {
    for (let tries = 1; ; tries += 1) {
      const found = await look().catch(() => "unknown");
      if (!found || tries >= TRIES) return found;
      await sleep(RETRY_CHECK_MS);
    }
  }

  // Everything up to the point where a person types a password. `isNewest` is
  // false while an older version is live, whose allowed addresses may differ.
  async function signInProblem(isNewest) {
    const providers = await fetch(`${site}/api/v1/auth/providers`, { signal: AbortSignal.timeout(30_000) });
    const offered = (await providers.json().catch(() => null))?.data;
    if (!offered) return "unknown";
    if (!offered.google) return "The Google button is missing. Check `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in [Render](https://dashboard.render.com).";
    const expected = env.SIGN_IN_DOMAINS.split(",").sort().join();
    if (isNewest && [...offered.domains].sort().join() !== expected) {
      return "The site accepts different email addresses than it should, so people outside the college may be able to join. Check `ALLOWED_EMAIL_DOMAINS` in [Render](https://dashboard.render.com).";
    }
    const start = await fetch(`${site}/api/v1/auth/google`, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
    const toGoogle = start.headers.get("location");
    if (start.status >= 500 || !toGoogle?.startsWith("https://accounts.google.com/")) {
      return `The Google button doesn't lead to Google (status ${start.status}). Read Logs in [Render](https://dashboard.render.com).`;
    }
    const google = await fetch(toGoogle, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
    if (google.headers.get("location")?.includes("/signin/oauth/error")) {
      return `Google refuses our sign-in request. In [Google Cloud](https://console.cloud.google.com/auth/clients), check that the client still exists and lists \`${site}/api/v1/auth/google/callback\` as a redirect address.`;
    }
    return null;
  }

  async function privacyProblem() {
    const open = [];
    let unsure = false;
    for (const address of PRIVATE_ADDRESSES) {
      const url = `${site}/api/v1${address}`;
      for (const headers of [{}, { Authorization: `Bearer ${FORGED_TOKEN}` }]) {
        const res = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(30_000) });
        await res.body?.cancel(); // whatever it holds is never read or logged
        if (res.ok && !open.includes(address)) open.push(address);
        if (!res.ok && res.status !== 401 && res.status !== 403) unsure = true;
      }
    }
    if (open.length) return open;
    return unsure ? "unknown" : null;
  }

  async function checkSignIn(isNewest) {
    const problem = await confirmed(() => signInProblem(isNewest));
    log(`Sign-in: ${problem ?? "ok"}`);
    if (problem === "unknown") return;
    if (!problem) return resolve("sign-in", "Sign-in works again.");
    await alert("sign-in", {
      title: "Students can't sign in to LCC DSA properly",
      text: `${problem}\n\nIf this started with a new version, roll back from Events in Render first.`,
    });
  }

  async function checkPrivacy() {
    const open = await confirmed(privacyProblem);
    log(`Private addresses: ${Array.isArray(open) ? "OPEN" : open ?? "ok"}`);
    if (open === "unknown") return;
    if (!open) return resolve("privacy", "Private pages need a sign-in again.");
    // The issue is public, so it doesn't say which address is open.
    await alert("privacy", {
      title: "URGENT: LCC DSA needs a security fix",
      text: "A check that visitors can't read private pages failed three times.\n\n1. In [Render](https://dashboard.render.com), open lcc-dsa, then Events, and roll back to the version before.\n2. If you can't, choose Suspend under Settings. The site goes down, but nothing more can be read.\n3. Then ask for a fix, privately. Don't write details here, because anyone can read this page.",
    });
  }

  async function checkDeployment() {
    const { sha, commit } = await github("/commits/main");
    if (/\[(skip (render|deploy|cd)|(render|deploy|cd) skip)\]/i.test(commit.message)) return;
    const [deployment] = await github(`/deployments?sha=${sha}&per_page=1`);
    const [status] = deployment ? await github(`/deployments/${deployment.id}/statuses?per_page=1`) : [];
    const state = status?.state;
    log(`Deployment of ${sha.slice(0, 7)}: ${state ?? "not started"}`);
    if (state === "success") {
      await resolve("deploy", "The newest version is live.");
      return true;
    }
    const change = `[${commit.message.split("\n")[0]}](${repoUrl}/commit/${sha})`;
    if (state === "failure" || state === "error") {
      return alert("deploy", {
        title: "A deployment of LCC DSA failed",
        text: `Render couldn't put the newest change live: ${change}. The version before it normally stays up.\n\nOpen [the deployment's log](${status.log_url || "https://dashboard.render.com"}) and read the last error.`,
      });
    }
    if (now() - Date.parse(commit.committer.date) > DEPLOY_WITHIN_MS) {
      return alert("deploy", {
        title: "The newest change isn't live on LCC DSA",
        text: `This was merged over an hour ago and hasn't been deployed: ${change}. Students still see the version before it.\n\nA failed check is the usual reason, because Render waits for all of them. Open [the checks](${repoUrl}/actions?query=branch%3Amain), and re-run the failed one or fix it. If all are green, open lcc-dsa in [Render](https://dashboard.render.com) and choose Manual Deploy.`,
      });
    }
  }

  if (env.SEND_TEST === "true") {
    await alert("test", { title: "Test alert from LCC DSA", text: "Nothing is wrong. If this reached your email, alerts work." });
    return resolve("test", "The test is over. A real alert closes like this once the problem is fixed.");
  }

  // The nightly update can't be read while the site is down, and one problem
  // should be one alert. One check failing to run doesn't stop the others.
  const errors = [];
  const attempt = (check) => check().catch((error) => { errors.push(error.message); return false; });
  const isNewest = (await attempt(checkDeployment)) === true;
  if (await attempt(checkSite)) {
    await attempt(checkPrivacy);
    await attempt(() => checkSignIn(isNewest));
    await attempt(checkNightly);
  }
  if (errors.length) throw new Error(errors.join("; "));

  // Optional: a service that alerts when this stops arriving, so that the
  // watcher itself is watched.
  if (env.HEARTBEAT_URL) {
    await fetch(env.HEARTBEAT_URL, { signal: AbortSignal.timeout(20_000) }).catch(() => log("The heartbeat wasn't delivered"));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  siteWatch({ env: process.env }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
