import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { siteWatch } from "../../../scripts/site-watch.mjs";

const HOUR = 3_600_000;
const START = Date.parse("2026-12-26T12:00:00Z");
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

// A made-up GitHub and site. The clock only moves when the watcher waits.
function world(overrides = {}) {
  const w = {
    clock: START, issues: [], comments: [], heartbeats: 0, internet: true,
    ready: () => json({ data: { db: true } }),
    home: () => new Response('<div id="root"></div>'),
    nightly: () => "ok",
    commit: { message: "Add a page", committer: { date: new Date(START - 2 * HOUR).toISOString() } },
    deployment: "success",
    providers: { google: true, email: false, domains: ["college.example"] },
    toGoogle: "https://accounts.google.com/o/oauth2/v2/auth?client_id=x",
    google: () => new Response("Choose an account"),
    api: () => json({}, 401),
    ...overrides,
  };
  const github = (path, { method = "GET", body }) => {
    const sent = body && JSON.parse(body);
    if (path.startsWith("/issues?")) return json(w.issues.filter((i) => i.state === "open"));
    if (path === "/issues") {
      const issue = { number: w.issues.length + 1, state: "open", ...sent };
      w.issues.push(issue);
      return json(issue, 201);
    }
    const [, number, comment] = path.match(/^\/issues\/(\d+)(\/comments)?$/) ?? [];
    if (comment) return w.comments.push(sent.body), json({}, 201);
    if (method === "PATCH") return json(Object.assign(w.issues[number - 1], sent));
    if (path === "/commits/main") return json({ sha: "abcdef1234", commit: w.commit });
    if (path.startsWith("/deployments?")) return json(w.deployment ? [{ id: 7 }] : []);
    if (path.startsWith("/deployments/7/statuses")) return json([{ state: w.deployment, log_url: "https://dashboard.render.com/log" }]);
    throw new Error(`Unexpected call: ${path}`);
  };
  w.fetch = async (url, options = {}) => {
    if (url.startsWith("https://api.github.com/repos/kavya/site")) return github(url.slice(39), options);
    if (url.includes("generate_204")) {
      if (!w.internet) throw new Error("offline");
      return new Response(null, { status: 204 });
    }
    if (url === "https://beat.example") return (w.heartbeats += 1), new Response("ok");
    if (url.startsWith("https://accounts.google.com/")) return w.google();
    if (url.endsWith("/auth/providers")) return json({ data: w.providers });
    if (url.endsWith("/auth/google")) return new Response(null, { status: 302, headers: { Location: w.toGoogle } });
    if (url.includes("/api/v1/") && !url.includes("/healthcheck/")) return w.api(url, options);
    if (url.endsWith("/ready")) return w.ready();
    if (url.endsWith("/nightly")) return json({ data: { state: w.nightly() } });
    return w.home();
  };
  w.run = (env = {}) => siteWatch({
    env: { SITE_URL: "https://site.example", SIGN_IN_DOMAINS: "college.example", GITHUB_REPOSITORY: "kavya/site", GITHUB_REPOSITORY_OWNER: "kavya", HEARTBEAT_URL: "https://beat.example", ...env },
    fetch: w.fetch, sleep: async (ms) => { w.clock += ms; }, now: () => w.clock, log: () => {},
  });
  w.open = () => w.issues.filter((i) => i.state === "open").map((i) => i.title);
  return w;
}
const down = () => { throw new Error("connection refused"); };

describe("site watch", () => {
  it("says nothing when everything works, and sends the heartbeat", async () => {
    const w = world();
    await w.run();
    expect(w.issues).toEqual([]);
    expect(w.heartbeats).toBe(1);
  });

  it("waits for a sleeping server, including behind a waking-up page", async () => {
    const w = world();
    w.ready = () => {
      if (w.clock - START < 60_000) return down();
      return w.clock - START < 120_000 ? new Response("<h1>Waking up</h1>") : json({ data: { db: true } });
    };
    await w.run();
    expect(w.issues).toEqual([]);
  });

  it("sends one alert for one outage, assigned to the owner, and closes it afterwards", async () => {
    const w = world({ ready: down });
    await w.run();
    await w.run();
    expect(w.open()).toEqual(["LCC DSA is down"]);
    expect(w.issues[0].assignees).toEqual(["kavya"]);
    w.ready = world().ready;
    await w.run();
    expect(w.open()).toEqual([]);
    expect(w.comments).toEqual(["The site is working again."]);
    w.ready = down;
    await w.run();
    expect(w.open()).toHaveLength(1);
  });

  it("tells a database problem and a broken home page apart from a dead server", async () => {
    const database = world({ ready: () => json({ data: { db: false } }, 503) });
    await database.run();
    expect(database.open()).toEqual(["LCC DSA can't reach its database"]);
    const page = world({ home: () => new Response("oops", { status: 500 }) });
    await page.run();
    expect(page.issues[0].body).toContain("home page, status 500");
  });

  it("doesn't blame the site when the watcher itself is offline", async () => {
    const w = world({ ready: down, internet: false });
    await expect(w.run()).rejects.toThrow("no internet");
    expect(w.issues).toEqual([]);
    expect(w.heartbeats).toBe(0);
  });

  it("gives a missed nightly update time to catch up before alerting", async () => {
    const w = world();
    w.nightly = () => (w.clock - START < 90_000 ? "late" : "ok");
    await w.run();
    expect(w.issues).toEqual([]);
    w.nightly = () => "late";
    await w.run();
    expect(w.open()).toEqual(["The nightly LeetCode update hasn't finished"]);
    w.nightly = () => "running";
    await w.run();
    expect(w.open()).toHaveLength(1);
    w.nightly = () => "ok";
    await w.run();
    expect(w.open()).toEqual([]);
  });

  it("alerts when the nightly update runs but fails", async () => {
    const w = world({ nightly: () => "failing" });
    await w.run();
    expect(w.open()).toEqual(["The nightly LeetCode update is failing"]);
  });

  it("alerts on a failed deployment at once, with its log", async () => {
    const w = world({ deployment: "failure" });
    await w.run();
    expect(w.open()).toEqual(["A deployment of LCC DSA failed"]);
    expect(w.issues[0].body).toContain("https://dashboard.render.com/log");
    w.deployment = "success";
    await w.run();
    expect(w.open()).toEqual([]);
  });

  it("alerts when a merge never deploys, but not while it still can", async () => {
    const w = world({ deployment: null });
    w.commit.committer.date = new Date(START - 10 * 60_000).toISOString();
    await w.run();
    expect(w.issues).toEqual([]);
    w.clock += HOUR;
    await w.run();
    expect(w.open()).toEqual(["The newest change isn't live on LCC DSA"]);
  });

  it("expects no deployment of a commit that asks for none", async () => {
    const w = world({ deployment: null });
    w.commit.message = "Fix a typo [skip render]";
    await w.run();
    expect(w.issues).toEqual([]);
  });

  it("still checks the site when the deployment check can't run, and reports the error", async () => {
    const w = world({ ready: down });
    const { fetch } = w;
    w.fetch = (url, options) => (url.includes("/commits/main") ? json({}, 500) : fetch(url, options));
    await expect(w.run()).rejects.toThrow("GitHub answered 500");
    expect(w.open()).toEqual(["LCC DSA is down"]);
  });

  it("sends a test alert without checking anything", async () => {
    const w = world({ ready: down });
    await w.run({ SEND_TEST: "true" });
    expect(w.issues).toMatchObject([{ title: "Test alert from LCC DSA", state: "closed" }]);
  });

  const googleSaysNo = () => new Response(null, { status: 302, headers: { Location: "https://accounts.google.com/signin/oauth/error?authError=x" } });
  it.each([
    ["the Google button is gone", { providers: { google: false, domains: ["college.example"] } }, "button is missing"],
    ["anyone's email is accepted", { providers: { google: true, domains: ["college.example", "gmail.com"] } }, "outside the college"],
    ["the button leads elsewhere", { toGoogle: "/login?error=x" }, "doesn't lead to Google"],
    ["Google refuses the request", { google: googleSaysNo }, "Google refuses"],
  ])("alerts when %s, then closes it", async (_, broken, reason) => {
    const w = world(broken);
    await w.run();
    expect(w.open()).toEqual(["Students can't sign in to LCC DSA properly"]);
    expect(w.issues[0].body).toContain(reason);
    const { providers, toGoogle, google } = world();
    Object.assign(w, { providers, toGoogle, google });
    await w.run();
    expect(w.open()).toEqual([]);
  });

  it("doesn't compare allowed emails while an older version is still live", async () => {
    const w = world({ deployment: "in_progress", providers: { google: true, domains: ["old.example"] } });
    w.commit.committer.date = new Date(START - 5 * 60_000).toISOString();
    await w.run();
    expect(w.issues).toEqual([]);
  });

  it.each([
    ["to a visitor", (url) => url.endsWith("/milestones/me/scores")],
    ["to a made-up admin token", (url, options) => url.endsWith("/admin/students") && options.headers.Authorization],
  ])("alerts when a private page opens %s, without saying which", async (_, opens) => {
    const w = world({ api: (url, options) => (opens(url, options) ? json({ data: "61.73" }) : json({}, 401)) });
    await w.run();
    expect(w.open()).toEqual(["URGENT: LCC DSA needs a security fix"]);
    expect(w.issues[0].body).not.toMatch(/61\.73|milestones|admin/);
  });

  it("neither alerts nor closes an alert when the private pages can't be checked", async () => {
    const w = world({ api: () => json({}, 200) });
    await w.run();
    w.api = () => json({}, 429);
    await w.run();
    expect(w.open()).toEqual(["URGENT: LCC DSA needs a security fix"]);
    const quiet = world({ api: () => json({}, 503) });
    await quiet.run();
    expect(quiet.issues).toEqual([]);
  });

  it("expects the same email domains as render.yaml", () => {
    const read = (path) => parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
    const { env } = read(".github/workflows/site-watch.yml").jobs.watch.steps.at(-1);
    const { value } = read("render.yaml").services[0].envVars.find(({ key }) => key === "ALLOWED_EMAIL_DOMAINS");
    expect(env.SIGN_IN_DOMAINS).toBe(value);
  });
});
