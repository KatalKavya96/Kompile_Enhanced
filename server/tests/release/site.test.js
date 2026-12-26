// The last check before a deploy: builds and starts the site exactly as Render
// will, on a throwaway database, then opens every page in Chrome.
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "./host.js";

const STUDENT = "aarav.mehta"; // milestone 3 in the sample data
const LEAST_TEXT = 40; // characters; every page has more
const PHONE = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };

let mongo, site, server, browser, password;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  const mongoUrl = mongo.getUri("release");
  site = await build(mongoUrl);

  // First on an empty database, then again over one with students in it.
  server = await site.start();
  expect(await server.stop()).toBe(0);
  await site.command("cd server && npm run seed");
  process.env.MONGO_URL = mongoUrl;
  const sample = await import("../../src/demo/sampleData.js");
  password = sample.DEMO_PASSWORD;
  await sample.addSampleStudents();
  server = await site.start();

  // CHROME_PATH is for computers without Google Chrome.
  const { CHROME_PATH } = process.env;
  browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: "chrome" });
});
afterAll(async () => {
  await browser?.close();
  await server?.stop();
  site?.remove();
  await mongo?.stop();
});

// A browser window that writes down everything that goes wrong in it.
async function visitor(options = {}) {
  const context = await browser.newContext({ baseURL: site.url, reducedMotion: "reduce", ...options });
  await context.route((url) => url.origin !== site.url, (route) => route.fulfill({ status: 204 }));
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(`error: ${error.message}`));
  page.on("console", (message) => {
    // A refused request is reported below, with its address.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) problems.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    const { pathname, origin } = new URL(response.url());
    // This is how the server says that a student has no Codeforces account.
    const expected = response.status() === 404 && pathname.startsWith("/api/v1/platforms/codeforces");
    if (origin === site.url && response.status() >= 400 && !expected) problems.push(`${response.status()} from ${pathname}`);
  });
  const open = async (path) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // A busy computer can go quiet between loading a page's code and showing
    // the page. A page that stays empty is reported by check().
    await page.waitForFunction((least) => document.body.innerText.trim().length >= least, LEAST_TEXT, { timeout: 20_000 }).catch(() => {});
  };
  return { context, page, problems, open };
}

async function signedIn(name, options) {
  const session = await visitor(options);
  await session.open("/login");
  const status = await session.page.evaluate(
    (body) => fetch("/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body }).then((r) => r.status),
    JSON.stringify({ email: `${name}@nst.rishihood.edu.in`, password }),
  );
  expect(status).toBe(200);
  session.problems.length = 0; // signed-out visitors get a 401 when the site asks who they are
  return session;
}

// Opens a page and returns what is wrong with it.
async function check({ page, problems, open }, path) {
  problems.length = 0;
  await open(path);
  const found = [...problems];
  const at = new URL(page.url());
  if (at.pathname + at.search !== path) found.push(`ended up on ${at.pathname}`);
  const text = await page.locator("body").innerText();
  if (text.includes("Something went wrong on this page")) found.push("the page crashed");
  if (text.trim().length < LEAST_TEXT) found.push("the page is almost empty");
  return found.map((problem) => `${path}: ${problem}`);
}

const STUDENT_PAGES = [
  "/workspace",
  "/workspace/juspay-oa",
  `/workspace/profile/${STUDENT.replace(".", "-")}`,
  "/workspace/profile/tara-bose",
  "/workspace/assignments",
  "/workspace/calendar",
  "/workspace/milestones",
  "/workspace/scores",
  "/workspace/sheets",
  "/workspace/sheets/leetcode-top-interview-150",
  "/workspace/company-kit",
  "/workspace/company-kit/google",
  "/workspace/resources",
  "/workspace/bookmarks",
  "/workspace/community",
  "/workspace/room",
  "/user_data",
];

it("runs on the Node.js version that Render uses", () => {
  expect(process.versions.node.split(".")[0]).toBe(site.nodeMajor);
});

it("opens every public page without an account", async () => {
  const session = await visitor();
  const found = [];
  for (const path of ["/", "/login", "/register", "/events", "/profile/tara-bose", "/no-such-page"]) found.push(...(await check(session, path)));
  // Asking who is signed in answers 401 here, and the site then tries to renew.
  expect(found.filter((p) => !/401 from \/api\/v1\/auth\/(current-user|refresh-token)$/.test(p))).toEqual([]);
  await session.open("/workspace");
  expect(new URL(session.page.url()).pathname).toBe("/login");
  await session.context.close();
});

describe.each([["a computer", { viewport: { width: 1440, height: 900 } }], ["a phone", PHONE]])("a student on %s", { concurrent: true }, (_, options) => {
  it("can open every page", async () => {
    const session = await signedIn(STUDENT, options);
    const found = [];
    for (const path of STUDENT_PAGES) found.push(...(await check(session, path)));
    expect(found).toEqual([]);

    // A new menu entry must be added to the list above.
    await session.open("/workspace");
    const menu = await session.page.locator('nav a[href^="/workspace"]').evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(menu.length).toBeGreaterThanOrEqual(5);
    expect(menu.filter((href) => !STUDENT_PAGES.includes(href))).toEqual([]);
    await session.context.close();
  });
});

it("shows a classmate's averages and none of their marks", async () => {
  const session = await signedIn(STUDENT);
  await session.open("/workspace/profile/tara-bose");
  const main = session.page.locator("main");
  await expect.poll(() => main.getByRole("heading", { name: "Milestone averages" }).count()).toBe(1);
  const text = await main.innerText();
  for (const own of ["Highest", "Taken", "Pass mark", "Juspay mock OAs", "Mock OA 1", "M1 contest"]) expect(text).not.toContain(own);
  // Typing the address of the admin page doesn't open it either.
  await session.open("/workspace/admin");
  expect(await session.page.getByRole("group", { name: "Admin sections" }).count()).toBe(0);
  await session.context.close();
});

it("lets an admin use every section", async () => {
  const session = await signedIn("demo.admin");
  const found = await check(session, "/workspace/admin");
  const sections = session.page.getByRole("group", { name: "Admin sections" }).getByRole("button");
  const count = await sections.count();
  expect(count).toBeGreaterThan(5);
  for (let i = 0; i < count; i += 1) {
    session.problems.length = 0;
    await sections.nth(i).click();
    await session.page.waitForLoadState("networkidle");
    found.push(...session.problems.map((problem) => `section ${i + 1}: ${problem}`));
  }
  expect(found).toEqual([]);
  await session.context.close();
});

it("keeps what a student ticks, and keeps them signed in when their token runs out", async () => {
  const { context, page, open } = await signedIn("meera.iyer");
  await open("/workspace/juspay-oa");
  const name = await page.locator('[role="checkbox"][aria-checked="false"]:visible').first().getAttribute("aria-label");
  const problem = page.getByRole("checkbox", { name, exact: true });
  await problem.click();
  await expect.poll(() => problem.getAttribute("aria-checked")).toBe("true");

  await context.clearCookies({ name: "accessToken" });
  await open("/workspace/juspay-oa");
  await expect.poll(() => problem.getAttribute("aria-checked")).toBe("true");
  await context.close();
});

it("closes LeetCode and opens the profile once a student has submitted there", async () => {
  const { context, page, open } = await signedIn("aditi.menon", PHONE);
  await context.route("https://leetcode.com/**", (route) => route.fulfill({ contentType: "text/html", body: "a problem" }));
  let submitted = false;
  await context.route("**/verify/leetcode/submission/check", (route) =>
    route.fulfill({ json: { data: { verified: submitted, handle: "aditi" } } }));

  await open("/workspace/milestones");
  await page.getByRole("button", { name: "Verify now" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /ReadMe/ }).waitFor();
  await dialog.getByRole("button", { name: /Submit on LeetCode/ }).click();
  const [leetcode] = await Promise.all([context.waitForEvent("page"), dialog.getByRole("link", { name: "Open LeetCode" }).click()]);
  await leetcode.waitForLoadState();
  expect(leetcode.url()).toMatch(/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/);

  submitted = true;
  await page.getByText("LeetCode verified").waitFor({ timeout: 20_000 });
  expect(new URL(page.url()).pathname).toBe("/workspace/profile/aditi-menon");
  await expect.poll(() => leetcode.isClosed()).toBe(true);
  await context.close();
}, 60_000);

it("carries a milestone from the admin's approval to the student's page", async () => {
  const [admin, student] = [await signedIn("demo.admin"), await signedIn("kabir.singh")];
  const milestone = async () => (await student.page.evaluate(() => fetch("/api/v1/milestones/me").then((r) => r.json()))).data.actual;
  expect(await milestone()).toBe(0);

  await admin.open("/workspace/admin");
  await admin.page.getByRole("button", { name: "Approve", exact: true }).click();
  await admin.page.getByText("Nothing here.").waitFor();
  expect(await milestone()).toBe(1);
  expect(await check(student, "/workspace/milestones")).toEqual([]);
  await Promise.all([admin.context.close(), student.context.close()]);
});

it("shows a contest date set by an admin on the home page of the students it is for", async () => {
  const [admin, next, other] = [await signedIn("demo.admin"), await signedIn("sara.khan", PHONE), await signedIn("rohan.das")];
  await next.open("/workspace");
  await next.page.getByText("Date to be announced").waitFor();

  await admin.open("/workspace/admin");
  await admin.page.getByRole("button", { name: "Contest dates" }).click();
  await admin.page.getByLabel("Contest day").fill("2099-01-16");
  for (const name of ["M1 contest", "M2 AI mock"]) await admin.page.getByRole("checkbox", { name }).check();
  await admin.page.getByRole("button", { name: "Add", exact: true }).click();
  const row = admin.page.locator("li", { hasText: "M2 AI mock" });
  await row.getByLabel("Start time").fill("10:00");
  await row.getByRole("button", { name: "Save" }).click();
  await admin.page.getByText("Start time saved").waitFor();

  await next.open("/workspace");
  await next.page.getByRole("heading", { name: "M2 AI mock", exact: true }).waitFor();
  expect(await next.page.getByText("Friday, 10:00 am").count()).toBe(1);
  await other.open("/workspace");
  await other.page.getByRole("heading", { name: "M1 contest", exact: true }).waitFor();
  expect(await other.page.getByText("M2 AI mock").count()).toBe(0);
  await Promise.all([admin, next, other].map((s) => s.context.close()));
});

it("reports no server faults along the way", () => {
  // The server prints a line like "[request id] GET /path" for each fault.
  expect(server.log().match(/^\[[\w-]+\] (GET|POST|PUT|PATCH|DELETE) .*/gm) ?? []).toEqual([]);
});
