// Records the landing page's videos from the demo site, so they can be made
// again whenever the site's look changes. Uses sample students only.
//
//   1. cd server && npm run demo -- --reset
//   2. cd client && npm install --no-save playwright && npx playwright install chromium
//   3. node scripts/record-landing.mjs            (all eight videos)
//      node scripts/record-landing.mjs tour-dark  (only names that contain this)
//
// Needs ffmpeg. The page's clock is stopped and moved on one frame at a time,
// so the videos are smooth however slow the computer is.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");

const SITE = process.env.DEMO_URL || "http://localhost:8000";
const OUT = fileURLToPath(new URL("../public/assets/landingPage/", import.meta.url));
const PASSWORD = "kompile-demo"; // the same for every sample student
const FPS = 30;
const MAX_KB = 700; // the free server sends only 5 GB a month

const SIZES = {
  desktop: { viewport: { width: 1280, height: 800 }, output: [1280, 800] },
  phone: { viewport: { width: 390, height: 700 }, output: [624, 1120], hasTouch: true, isMobile: true },
};

// Juspay is left out because this page is public, and the drive ends.
const HIDE = `
  nav > .gold-ring, li:has(> * > * > a[href="/workspace/juspay-oa"]), a[href="/workspace/juspay-oa"] { display: none !important; }
  .fixed.cursor-pointer > button { display: none !important; } /* the opening's Skip */
  .li-bar { display: none !important; } /* the LinkedIn follow bar */
  [data-rht-toaster] { display: none !important; } /* the sample accounts can't sync */
  ::-webkit-scrollbar { display: none; }
  #demo-cursor { position: fixed; left: 0; top: 0; z-index: 99; width: 22px; pointer-events: none; }
`;
const CURSOR = `<svg id="demo-cursor" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1-4 7z" fill="#fff" stroke="#16191d" stroke-width="1.5" stroke-linejoin="round"/></svg>`;

// Each video ends where it starts, so the loop has no jump.
const VIDEOS = {
  // The milestones page: a new milestone breaks through, then a look at the levels.
  milestones: {
    student: "arjun.rao",
    path: "/workspace/milestones",
    ready: "h2:has-text('Milestone 5')",
    opening: true,
    async play(film) {
      await film.hold(700);
      await film.startOpening();
      await film.hold(2900);
      await film.scrollTo("h2:has-text('Milestone 4')", 2600);
      await film.hold(1400);
      await film.scrollTo(null, 1800);
      await film.hold(300);
    },
  },
  // A walk through the leaderboard and the student's profile.
  tour: {
    student: "aarav.mehta",
    path: "/workspace/community",
    ready: "text=Tara Bose",
    async play(film) {
      await film.hold(900);
      await film.click("button:has-text('Peak rating')", "text=Tara Bose");
      if (film.phone) await film.scrollTo("text=Tara Bose", 1200); // the filters fill a phone's screen
      await film.hold(1300);
      if (film.phone) await film.scrollTo(null, 900);
      await film.visit("/workspace/profile/aarav-mehta", "text=Milestone scores");
      await film.hold(900);
      if (film.phone) await film.scrollTo("text=Milestone scores", 1000);
      await film.click("[aria-label='Milestone'] button:has-text('M3')", "h3:has-text('Milestone 3'), p:has-text('Milestone 3')");
      await film.hold(1600);
      await film.scrollTo("text=Milestones earned", 1700);
      await film.hold(700);
      await film.scrollTo("text=Submissions", 1500);
      await film.hold(1100);
      await film.scrollTo(null, 1300);
      await film.visit("/workspace/community", "text=Tara Bose");
      await film.hold(300);
    },
  },
};

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// Runs in the page: moves every CSS and scripted animation on by one frame.
function stepAnimations(ms) {
  window.demoTimes ??= new WeakMap();
  for (const animation of document.getAnimations()) {
    if (animation.playState === "finished") continue;
    if (!window.demoTimes.has(animation)) {
      animation.pause();
      window.demoTimes.set(animation, 0);
    }
    const time = window.demoTimes.get(animation) + ms;
    window.demoTimes.set(animation, time);
    if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
    else animation.currentTime = time;
  }
}

class Film {
  constructor(page, encoder, phone) {
    Object.assign(this, { page, encoder, phone, frames: 0, time: 0, cursor: { x: 760, y: 430 } });
  }

  // Films for `ms`, calling `move(0 to 1)` before each frame.
  async roll(ms, move) {
    const count = Math.round((ms / 1000) * FPS);
    for (let i = 1; i <= count; i += 1) {
      await move?.(ease(i / count));
      const next = Math.round((++this.frames * 1000) / FPS);
      await this.page.clock.runFor(next - this.time);
      await this.page.evaluate(stepAnimations, next - this.time);
      this.time = next;
      const picture = await this.page.screenshot({ type: "jpeg", quality: 95, animations: "allow", caret: "initial" });
      if (!this.encoder.stdin.write(picture)) await new Promise((done) => this.encoder.stdin.once("drain", done));
    }
  }

  hold(ms) {
    return this.roll(ms);
  }

  async scrollBy(distance, ms) {
    const from = await this.page.evaluate(() => window.scrollY);
    await this.roll(ms, (t) => this.page.evaluate((y) => window.scrollTo(0, y), from + distance * t));
  }

  // Scrolls until the element is near the top; null is the top of the page.
  async scrollTo(selector, ms) {
    const from = await this.page.evaluate(() => window.scrollY);
    const top = selector && (await this.page.locator(selector).first().boundingBox()).y - 140;
    await this.scrollBy(selector ? top : -from, ms);
  }

  // Opens a page of the workspace from its menu, which phones keep folded away.
  async visit(path, ready) {
    if (this.phone) {
      await this.click("summary:has-text('Menu')", "nav[aria-label='Workspace']");
      await this.hold(700);
    }
    await this.click(`a[href='${path}']`, ready);
  }

  async click(selector, ready) {
    const target = this.page.locator(selector).filter({ visible: true }).first();
    const box = await target.boundingBox();
    if (this.phone) {
      await target.evaluate((el) => el.scrollIntoView({ inline: "center", block: "nearest" }));
      await target.click();
    } else {
      const from = { ...this.cursor };
      const to = { x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2 };
      await this.roll(900, async (t) => {
        this.cursor = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        await this.page.mouse.move(this.cursor.x, this.cursor.y);
        await this.page.evaluate(({ x, y }) => {
          document.getElementById("demo-cursor").style.transform = `translate(${x}px, ${y}px)`;
        }, this.cursor);
      });
      await this.page.mouse.click(this.cursor.x, this.cursor.y);
    }
    await this.settle(ready);
  }

  // Waits, off camera, for the next page's data. The page's own timers have to
  // run for it to arrive.
  async settle(ready) {
    await this.page.waitForLoadState("networkidle");
    const sign = this.page.locator(ready).filter({ visible: true }).first();
    for (let tries = 0; !(await sign.isVisible()); tries += 1) {
      if (tries === 200) throw new Error(`Never saw ${ready} on ${this.page.url()}`);
      await this.page.clock.runFor(50);
      await new Promise((done) => setTimeout(done, 50));
    }
  }

  startOpening() {
    return this.page.evaluate(() => window.startOpening());
  }
}

async function record(browser, name, theme, size) {
  const video = VIDEOS[name];
  const { output: [width, height], ...device } = SIZES[size];
  const file = `${OUT}${name}-${theme}${size === "phone" ? "-phone" : ""}`;
  const context = await browser.newContext({ ...device, deviceScaleFactor: width / device.viewport.width, reducedMotion: "no-preference" });
  const signIn = await context.request.post(`${SITE}/api/v1/auth/login`, {
    data: { email: `${video.student}@nst.rishihood.edu.in`, password: PASSWORD },
  });
  if (!signIn.ok()) throw new Error(`Couldn't sign in as ${video.student}. Is the demo running at ${SITE}?`);
  const { user } = (await signIn.json()).data;

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.clock.install();
  await page.addInitScript(({ theme, seen }) => {
    localStorage.setItem("theme", theme);
    // With no record of an earlier opening, the site plays it in full.
    if (seen) localStorage.setItem("milestone-opening", seen);
    // The opening waits for a free moment; hold it until the film asks for it.
    window.requestIdleCallback = (start) => { window.startOpening = start; return 0; };
  }, { theme, seen: video.opening ? null : `${user._id}|9|${new Date().toDateString()}` });
  await page.goto(`${SITE}${video.path}`);
  await page.addStyleTag({ content: HIDE });
  await page.evaluate(() => document.fonts.ready);

  const encoder = spawn("ffmpeg", [
    "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", `scale=${width}:${height}:in_range=full:out_range=tv,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryslow", "-crf", "28", "-tune", "animation", "-g", "300",
    "-movflags", "+faststart", "-an", `${file}.mp4`,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const encoded = new Promise((done, fail) => encoder.on("close", (code) => (code ? fail(new Error(`ffmpeg stopped: ${code}`)) : done())));

  const film = new Film(page, encoder, size === "phone");
  await page.locator(video.ready).filter({ visible: true }).first().waitFor();
  await page.waitForLoadState("networkidle");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  if (size === "desktop" && name === "tour") {
    await page.evaluate(({ svg, x, y }) => {
      document.body.insertAdjacentHTML("beforeend", svg);
      document.getElementById("demo-cursor").style.transform = `translate(${x}px, ${y}px)`;
    }, { svg: CURSOR, ...film.cursor });
  }
  await video.play(film);
  encoder.stdin.end();
  await encoded;
  await context.close();

  // The still that shows first is the video's own first frame.
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${file}.mp4`, "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", `${file}.webp`]);
  const kb = Math.round(statSync(`${file}.mp4`).size / 1024);
  console.log(`${file.slice(OUT.length)}: ${(film.frames / FPS).toFixed(1)} s, ${kb} KB${kb > MAX_KB ? "  TOO BIG, aim for under " + MAX_KB : ""}`);
}

mkdirSync(OUT, { recursive: true });
const wanted = process.argv[2] ?? "";
const jobs = Object.keys(VIDEOS)
  .flatMap((name) => ["dark", "light"].flatMap((theme) => Object.keys(SIZES).map((size) => [name, theme, size])))
  .filter(([name, theme, size]) => `${name}-${theme}-${size}`.includes(wanted));
const browser = await chromium.launch();
try {
  // Two at a time: each one keeps a browser page and an encoder busy.
  await Promise.all([0, 1].map(async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await record(browser, ...job);
  }));
} finally {
  await browser.close();
}
