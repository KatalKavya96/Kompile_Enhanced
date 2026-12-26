# LCC DSA

LCC DSA tracks the DSA milestones of Newton School students for the placement cell, alongside coding profiles, question sheets, interview preparation and room contests. It is built on [Kompile](https://github.com/sarthak-gupta229/Kompile) by Sarthak Gupta. The code that comes from Kompile is under the MIT License in [LICENSE-KOMPILE](LICENSE-KOMPILE).

## Features

### Profile Tracker

- Combine LeetCode and Codeforces stats in a public profile with activity heatmaps, problem counts by difficulty, topic and language breakdowns, and competitive ratings.
- Your first visit to your own profile each day automatically syncs connected platforms that have yet to sync successfully that day. The daily check uses your browser’s time zone and skips platforms without a saved username. You can also sync manually and see which platform failed if a sync runs into an error.
- Update your bio, education, and platform usernames in account settings. Profile editing and platform setup controls are available to the owner.

### Practice and workspace

- Track progress through Striver A2Z, Love Babbar, Master DSA, and Advanced DSA. Browse by topic, mark questions complete, and bookmark questions for review.
- Practice with company-wise question kits for employers such as Google, Amazon, Meta, and Microsoft. Search and filter questions, sort by frequency, track completion, and review topic and difficulty analytics.
- Review saved questions on the Bookmarks page.

### Contest Tracker

- Browse LeetCode contests in a calendar and event list. Open the original contest page to learn more or register, and see in-app alerts for contests happening today.

### Community and rooms

- Compare total solved questions, LeetCode ratings, and Codeforces ratings on the community and room leaderboards.
- Create rooms or join with an invite code. Each room shows its admins, who can grant or revoke contest creation access for individual members. If the only admin leaves, the longest-standing member takes over.
- Schedule a room contest by setting its start time, duration, question count, and points per Easy, Medium, and Hard solve. Any difficulty can award zero points.
- Select LeetCode questions from Love Babbar, Master DSA, and Advanced DSA. Filter by sheet, topic, or difficulty, search by title, and open questions in a new tab while selecting them.
- Questions unlock when the contest starts. A room admin or the contest creator can end a live contest early.
- Use **Verify solve** to check the 10 most recent accepted submissions for your verified LeetCode account. Each question scores once, and only submissions made during the contest qualify. Verification stays open for three minutes after the contest ends.
- Follow the contest leaderboard as verified points come in. It refreshes every 15 seconds while scoring is open, and tied scores favor the member who reached the score earlier. The room’s **Contest Points** leaderboard adds each member’s verified points across all contests in that room.

### Accounts and display

- Sign in with Google or email and password. Email accounts support verification, password changes, and password recovery.
- Each approved milestone has its own badge, and the student's name takes that milestone's colours and animation wherever it appears.
- Students with a milestone also get their own site theme, an opening animation (in full when the milestone is new, then a short one once a day) and a cursor trail on computers. **Milestone effects** in the account menu turns all three off. Devices set to reduce motion show no movement.
- Switch between dark mode (the default) and light mode from the top bar. The choice is remembered in that browser.
- Use the workspace on desktop, tablet, or phone. On smaller screens, workspace navigation collapses and room leaderboards and contest forms adapt to the viewport.

## Tech stack

- **Frontend** uses React, Vite, React Router, Tailwind CSS, Axios, and Lucide.
- **Backend** uses Node.js, Express, MongoDB, and Mongoose. Authentication uses JWTs, HttpOnly cookies, bcrypt, and Passport for Google sign-in.
- **Integrations** include LeetCode GraphQL (profiles and the contest calendar), Codeforces REST, and Resend for email.

## Try it on your computer

With Node.js 22.12 or later, these commands run everything with sample students. You don't need a database or any accounts.

```bash
git clone https://github.com/KatalKavya96/Kompile_Enhanced.git
cd Kompile_Enhanced/server
npm ci
npm run demo
```

It prints the address and the demo sign-ins. `npm run demo -- --reset` starts over with fresh data.

### Landing page videos

The landing page plays short recordings of the demo. Make them again after the site's look changes: with the demo running, follow the steps at the top of `client/scripts/record-landing.mjs`. Keep each video under 700 KB, because the free server sends only 5 GB a month.

## Private files stay out

This repository is public, and git keeps old versions of deleted files. So `npm ci`, `npm install`, `npm run dev` and `npm run demo` switch on a check that refuses a commit or a push containing marks, student lists, spreadsheets, PDFs, database backups, `.env` files, screenshots, real college emails, enrollment numbers, passwords or keys. The message names the file and the reason. GitHub runs the same check on every pull request, and a failed check stops the deploy.

- After a fresh clone, run `npm ci` in `server` or `client` before your first commit. Until then the check is off.
- In tests and examples, use made-up students: emails without digits and enrollment numbers starting with 9999.
- The check can't read pictures. Look at every new image yourself before committing it.
- If a safe file is refused, add it to `ALLOWED` in `scripts/private-files.mjs`. Don't use `git commit --no-verify`, which skips the check.

## Merging to main

Merging to `main` puts the change live for students. Green checks only prove what someone thought to test, so a person still reads every change that students can feel.

| Change | Who merges |
|---|---|
| Dependabot's small security fixes for development tools that never run on or build the live site | Merges by itself when green |
| Everything else | Read it, press **Enable auto-merge** once, and GitHub merges it when green |

Read these line by line, even when every check is green: sign-in, marks, who can see what, the database, packages the live site runs, and anything in `.github` or `scripts`, because a change there can weaken the checks that judge it.

What a pull request must pass:

- `private-files`: no marks, student data, passwords or keys.
- `packages`: no added package with a known high-severity flaw, none published in the last 3 days, and none that differs from npm's own copy.
- `code-scan`: GitHub's scan for security mistakes. Findings are under Security, then Code scanning. If one is wrong, dismiss it there with a reason.
- `client`, `server`, `release`: the tests, the build, and the whole site started as Render starts it.

The rules GitHub enforces are in `.github/rulesets/protect-main.json`. GitHub doesn't read that file by itself: after a change, import it under Settings, Rules, Rulesets, and delete the old one. In an emergency an admin can set the ruleset to Disabled, merge, and set it back to Active.

## Package security updates

Dependabot opens a pull request when a package has a published security problem and a fix exists. Fixes for development tools arrive apart from the rest, and a fix that needs a new major version gets its own. When one can't merge by itself, a comment on it says why. Its own fixes may be younger than 3 days, because the version you have is known to be unsafe: you choose between waiting and merging. Don't run `npm audit fix --force`, which installs breaking versions without asking. The settings are in `.github/dependabot.yml`, and the rules for merging in `scripts/auto-merge.mjs`.

## Getting started

Use Node.js 22.12 or later, npm, and a local or hosted MongoDB instance.

```bash
git clone https://github.com/KatalKavya96/Kompile_Enhanced.git
cd Kompile_Enhanced
```

Create `server/.env` and replace the placeholders with your own configuration.

```dotenv
PORT=8000
MONGO_URL=mongodb://localhost:27017/lcc-dsa
CORS_ORIGIN=http://localhost:5173
CLIENT_URL=http://localhost:5173
ACCESS_TOKEN_SECRET=replace_with_a_long_random_secret
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_SECRET=replace_with_a_different_long_random_secret
REFRESH_TOKEN_EXPIRY=7d
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:8000/api/v1/auth/google/callback
```

Google login is optional: leave `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` blank and the app runs with email login only. If you set them, register the same callback URL in your Google OAuth client. Set `RESEND_API_KEY` for email.

Create `client/.env` with the backend base URL.

```dotenv
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Install dependencies and start the server and client in separate terminals from the repository root.

```bash
# Terminal 1
cd server
npm ci
npm run dev
```

```bash
# Terminal 2
cd client
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). On a fresh database, run `npm run seed` from `server` to import the bundled Master DSA, Advanced DSA, LeetCode Top Interview 150 and company question data. The Love Babbar and Striver A2Z migrations read from existing MongoDB source collections.

## Upgrading an existing database

Phase 1 added onboarding. Every student must give a batch and a LeetCode username before using the app. To mark existing students who already have both, run a dry run first and then apply it.

```bash
cd server
npm run migrate:phase1            # report only
npm run migrate:phase1 -- --apply # write changes
npm run migrate:phase2            # list duplicate handles (Phase 2)
npm run migrate:phase2 -- --apply # build the unique handle index
npm run migrate:milestone-mocks            # M2/M3 AI mock checks (22 Dec 2026)
npm run migrate:milestone-mocks -- --apply # write changes
```

## LeetCode verification and nightly sync

Students prove they own their LeetCode account in one of two ways:

- **Submit on LeetCode** (quicker): the server picks a problem from `server/src/config/verifyProblems.js`, the student presses Submit on it within 10 minutes, and any answer counts, even a wrong one. Only the account's owner can submit from it, and LeetCode lists recent submissions publicly. The page asks the server every 8 seconds while it is on screen and every 15 to 30 seconds while the student is on LeetCode; students asking within the same second share one request to LeetCode. When the submission appears, the site closes the LeetCode tab and opens the student's profile. A browser that has cut the two tabs apart leaves the LeetCode tab open, and the student switches back.
- **ReadMe code:** the student pastes a one-time code (valid for 30 minutes) into the ReadMe of their LeetCode profile and presses Check.

Only verified accounts count toward milestones, and the database allows each LeetCode account to be verified by one student only. Typing a username without verifying it reserves nothing: when the real owner verifies it, it is removed from anyone else who typed it. Until they verify, a red reminder floats on every page. Students can shrink it to a button but not close it.

Every night at 03:00 India time, the server re-syncs every onboarded student whose profile is more than 20 hours old. It syncs a few students at a time and records a summary in the audit log. If several server instances run, a lock makes sure only one of them does the sync. If the server was asleep or restarting at that time, it catches up a minute after it next starts. `npm run sync:profiles` runs the same sync by hand. The settings are in `server/.env.example`.

## Milestones

Each level has two kinds of requirements. LeetCode requirements (question count, peak rating, contest badge, the Top Interview 150 sheet) come from the student's verified account and decide their predicted milestone. Newton requirements are contest or mock scores that admins enter; the best attempt counts. The pass mark is 70% of test cases for the M1 contest, 85% for the M2 AI mock and 70% for the rest, and admins can change each one under **Newton scores**. The student and admins see the pass mark, the highest score (green when it passes, red when it doesn't) and the average. M1 needs a contest, M2 an AI mock, M3 a contest and an AI mock, M4 a mock. M4 also needs LeetCode's **Knight** badge, and M5 needs **Guardian** plus five peer mock interviews, which the site can't see: the admin confirms them by approving the level. LeetCode gives these badges by percentile and takes them away when the rating drops, so the site uses the badge LeetCode reports and counts it for good once seen. Guardian counts as Knight too. A badge held and lost before the student's first sync can't be seen. When everything for the next level is met, the student sends it for review, and an admin approves or declines it with a note. An admin can also pass a student who meets everything without a request, from **Students**. Admins can't review or pass themselves, so a second admin is needed for that.

Awards are permanent and can't be edited or deleted. After a student's first award, their LeetCode account is locked. Everyone can see a student's achieved milestone; only the student and admins see the predicted one. Default levels live in `server/src/config/milestoneDefaults.js` and are copied to the database the first time they're needed.

A line divides a student's profile: milestones and pod work above it, LeetCode and Codeforces stats below. The top part has one card for milestone scores. Its M1 to M5 buttons switch a ring that shows the average, with the pass mark, the highest score and how many contests or mocks were held and taken. Milestones after the one the student is working towards are locked, unless they already have a score there. Only the student and admins see scores. The profile also shows what is left for the next milestone, Juspay OA and assignment problems solved, and the enrollment number to the same people, and the milestones earned to everyone. Anyone signed in sees the student's place in their batch beside the name, in the leaderboard's order.

The student menu has five entries: **Home**, **Practice** (assignments, sheets, companies and resources), **Progress** (milestones and scores), **Leaderboard** and **Profile**. It is the sidebar on computers and a bar at the bottom on phones. Pages kept their addresses; only the tabs around them changed (`client/src/pages/Workspace/navItems.js`).

**Home** answers what to do now, how close the next milestone is and where the student stands. Its headline names the nearest gap, such as "13 marks away from Milestone 1". Below it are the Juspay OA (gold, until its day) and the student's own next contest (Newton blue in every milestone theme). The nearer one is large, with a countdown. For a student who hasn't verified LeetCode, the red Verify card is the large one and takes the place of the floating notice. Only the newest announcement shows, and closing it lasts until a newer one is posted. The rules are in `client/src/lib/home.js` and `server/src/services/nextContest.js`.

**Scores** (`/workspace/scores`) lists every contest, mock and Juspay mock OA held, grouped by milestone, and gives each one its own address with the score, how far it is from the pass mark, the change since the student's last attempt that counts, and attendance. A student sees only their own. **Juspay mock OAs** belong to no milestone and never count towards one; their marks and attendance also show as a card on the profile and on the Juspay OA page. Admins create them under Newton scores.

## Assignments

The Assignments tab in Practice has a tab for each type of assignment: DSA Space, Practice OA, Juspay OA, Contests and Advanced. Each tab has its own address (`?type=contest`), and a type with no assignments has no tab until it gets some. Each page opens with one problem to solve next: the first unsolved one asked in a Juspay OA, or else the first unsolved one (`nextProblem` in `client/src/lib/assignments.js`). The Juspay OA tab leads to that type's own page, which holds Mock OA 1, the OA Problem Set and the Hackathon Set. A golden ring and a countdown point students to it from the home page and the sidebar until the drive on 5 January 2027 (`client/src/lib/juspay.js`). Both pages list problems asked in a Juspay OA first. Each problem appears in one assignment only: the first session that covered it. The OA Problem Set holds the portal problems no session has covered yet. Assignments don't count towards milestones.

- **LeetCode problems** are confirmed from the student's verified account: during every profile sync, and when they press **Check my LeetCode**. LeetCode shows only an account's 20 most recent accepted submissions, so older solves have to be ticked by hand or submitted again.
- **Newton portal problems** are ticked by the student and shown as self-reported, because the portal has no API.

**Do this today** on the home page picks three of these problems for each student, once a day at their first visit, and keeps them until midnight in India (`server/src/services/today.service.js`):

- **New ones** start with the student's weakest topic, the one with the fewest problems solved on LeetCode: a warm-up first, then one asked in a Juspay OA. Topics from the last list wait their turn. Optional problems come only when the rest are solved.
- **Revision:** a solved problem comes back after 3, 7 and 21 days. One of the three is a revision whenever any is due, and all three can be once nothing new is left. The student ticks it, or solves it on LeetCode again. A late revision moves the later ones back.

The problems live in `server/src/config/assignments.js`. If a session brings a new pattern, add it to `server/src/config/practiceTopics.js`. To add one, edit that file and deploy: its `section` sets the type, and `ASSIGNMENT_TYPES` lists the types. If the session covers a problem from the OA Problem Set, move it; ticks are kept.

## Admin console

Admins see an **Admin** link in the workspace sidebar (`/workspace/admin`). It has these sections:
- **Reviews:** approve milestone requests, or decline them with a note.
- **Contest dates:** add a contest day and tick everything held on it (such as the M1 contest and the M2 AI mock). Start times are optional and can be added later. Each student sees the nearest date of the contest they still have to pass, through the whole day in India, or "Date to be announced". A student who passed the M1 contest but is short of questions already sees M2's date. Each contest is an ordinary event, so its marks are uploaded under Newton scores afterwards.
- **Newton scores:** create contests and mocks, correct their title or date, delete one entered by mistake (awards stay), and upload a CSV with `email` (or `enrollment no` or `username`) and `score` columns. An optional `attendance` column takes Class (or Present), Home, NA or Absent, and students see that label beside the score. NA means the list doesn't say where it was taken, and is also what a score uploaded without the column gets. A score from home is shown but never counts towards a milestone pass, its highest or its average; in Juspay mock OAs it counts like any other. NA scores count, and an absent student shows as Absent with no score. An enrollment number is linked to one email for good on the student list, and scores uploaded by number are matched through it. Scores for college emails without an account are kept and added when that student first signs in; Every contest and mock held is shown on each student's Milestones page, as NA when they have no score; tick **All results are in** once a list is complete, so the label changes from "Score to be updated" to "No score recorded". **Results** on each event lists everyone with their highest and average, and marks who hasn't joined.
- **Students:** search and filter, see each student's progress and history, pass a student for their next milestone once every requirement is met (**Ready to pass** lists them, except for M5, because the site can't see the peer mocks), and change a locked LeetCode account with a reason. Upload the official student list (`email`, and optionally `enrollment no`, `name`, `group`, `batch`, such as 2024-28) to see who hasn't joined, and download everyone's progress as a CSV.
- **Who can join** (in **Students**): off, any college account can use the site. On, only emails on the uploaded student list can, plus admins; it is checked on every request, so pages that are already open stop working too. Anyone else can only see a notice that tells them to ask their pod lead. The section lists the accounts that aren't on the list, before you turn it on as well, and **Add** puts one on it. Accounts and data are kept, but while they are shut out they aren't on the leaderboard, in **Needs help** or in the nightly sync, which saves server time. Their public profile link still opens. An empty list keeps nobody out, and uploads only ever add people.
- **Drop-off:** follows the batch from the student list through each milestone contest and mock: who sat it, who passed, and who went on to the next one. Results held for students who haven't joined are included. A student counts in a step only after passing the one before, an attempt from home counts as neither sitting nor passing, and nobody is counted as missing a contest they no longer needed. Each gap has its list of students to follow up with, and **Home** lists every score taken from home, OA mocks included, and **NA** the scores whose place isn't recorded. The rules are in `server/src/services/dropOff.service.js`.
- **Needs help:** whom to message, in four lists: verified students with no LeetCode activity for 7 days (**Inactive**), students with one requirement left for their next milestone (**One step away**), students who haven't verified LeetCode (**Not verified**), and verified students whose numbers are missing, more than 3 days old or belong to a username LeetCode no longer has (**Not updating**). A student the site has no fresh numbers for is never called inactive. **Copy emails** copies the list on screen. The rules are in `server/src/services/needsHelp.service.js`.
- **Assignments:** how many assignment problems each student has solved, and how many LeetCode confirmed.
- **Announcements:** post a notice on every student's home page, edit it or remove it. Give it a last day (India time) and it disappears by itself afterwards; ended ones stay in this list. Notices are plain text, and full http(s) links in them can be clicked. The home page shows the three newest first.
- **Audit log:** a read-only list of every sensitive change.
- **Setup:** checks from the live server, such as whether it can reach LeetCode and when the last nightly sync ran.

Every admin API checks the role on the server and is never cached. Make someone an admin with `npm run set-role`.

## Leaderboards

The Community page shows the pod leaderboard: everyone with an account, admins included. By default it orders people by approved milestone, then by questions solved. You can also rank by questions, peak rating or current rating. The page opens with the student's own place and what it takes to move up (`client/src/lib/leaderboard.js`). Buttons show one milestone at a time, and the batch, LeetCode status, questions and peak rating filters behind the Filters button work together with them. LeetCode numbers from an account that isn't verified are shown and labelled "Not verified", but they don't count towards a rank. Accounts with an unconfirmed email address aren't listed. Tied students share a rank (1, 2, 2, 4), people without a contest rating come last on the rating boards with no rank, as do unverified accounts on every LeetCode board, and each student always sees their own rank. Results are cached for 60 seconds (`LEADERBOARD_CACHE_MS`), and the cache is cleared whenever a milestone is awarded.

## LCC Admin tag

Accounts with the admin role carry an "LCC Admin" tag beside their name on the leaderboard, profiles and rooms, so students can see who runs LCC DSA. The tag follows the role set with `npm run set-role`; there is no profile setting for it.

## Contest calendar and resources

The contest calendar shows LeetCode contests, in India time. Students open it from **Contest calendar** on Home (`/workspace/calendar`); visitors see the same page at `/events`, which sends anyone signed in to the workspace. The server reads them from LeetCode when it starts and every 6 hours, so it needs no key, and keeps the last ones it read if LeetCode doesn't answer. LeetCode announces only its next two contests, so later ones appear as they are announced. The API accepts `platforms=leetcode` and returns at most 100 days per request.

The Practice page has three tabs: Sheets (`/workspace/sheets`), Companies (`/workspace/company-kit`) and Resources (`/workspace/resources`). Each tab keeps the address it had as a separate page. Admins add and remove the Newton OA and other links on the Resources tab. Only http(s) links are accepted, and every change is audited. Room leaderboards for LeetCode metrics list only students with a verified LeetCode account, and no admins.

## Sessions and limits

A sign-in lasts 7 days on up to five devices. The access token lasts 15 minutes and the site renews it in the background; each refresh token works once and only its hash is stored. Changing or resetting a password signs out every other device at once.

Campus Wi-Fi puts many students behind one IP address, so sign-in attempts are limited per IP and email (20 in 15 minutes), with a wider limit per IP (300). Other API calls are limited per signed-in student, with a tighter limit on profile edits and new rooms. The settings are in `server/.env.example`.

## Deploying

Follow [DEPLOY.md](DEPLOY.md). One server runs the API and serves the built site, so both share one address and Safari accepts the sign-in cookies. At startup the server checks its settings, and refuses to start with weak secrets or no working sign-in method. On redeploys it finishes the requests in flight, stops the scheduled jobs and closes the database within 15 seconds.

Every response carries an `X-Request-Id`. A 500 error includes it, so a student's error report can be matched to the server log. CI fails if a shipped package has a known high-severity vulnerability.

