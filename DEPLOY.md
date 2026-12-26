# Deploying LCC DSA

LCC DSA runs as one web service on Render with a MongoDB Atlas database. It is separate from the original Kompile: use a new Atlas project, a new Google client and new keys, never the original's.

The service serves the site and the API from one address. On two addresses, the sign-in cookies count as third-party and Safari blocks them, so students on iPhones couldn't stay signed in.

## 1. Database

1. In [MongoDB Atlas](https://cloud.mongodb.com), create a project and a free cluster, near Singapore if you keep the region in `render.yaml`.
2. Add a database user with a long random password and the "Read and write to any database" role.
3. Under Network Access, allow `0.0.0.0/0`. Render's free servers have no fixed address, so the password is what protects the data.
4. Copy the connection string and put a database name before the `?`, for example `...mongodb.net/lcc-dsa?retryWrites=true`. This is `MONGO_URL`.

## 2. Google sign-in

1. In [Google Cloud](https://console.cloud.google.com), create a project and set up the OAuth consent screen. If you're using a university account, choose **Internal**; otherwise choose **External** and publish the app. LCC DSA asks students only for name, email and picture.
2. Create an OAuth client of type "Web application". Its redirect URI is `https://YOUR-SERVICE.onrender.com/api/v1/auth/google/callback`. You learn the exact address in step 3, so come back and fill it in.
3. Keep the client ID and secret for step 3.
4. To sync marks from a Google Sheet (Admin, Newton scores), turn on the [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com) in the same project. An admin who presses Sync is then asked to let LCC DSA view their sheets. It is view-only, used once and never stored; students are never asked.

Email sign-up is optional. It needs a domain you own that is verified in Resend, because Resend's shared address only delivers to your own inbox. Its free plan sends 100 emails a day. Without `RESEND_API_KEY`, students see only the Google button.

## 3. Render

1. In [Render](https://dashboard.render.com), choose New, then Blueprint, and pick this repository. It reads `render.yaml`.
2. Fill in `MONGO_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The token secrets are generated for you.
3. Deploy, copy the service's address, and finish the redirect URI in Google.

With a custom domain, also set `PUBLIC_URL` to it and add its redirect URI in Google.

The `free` plan sleeps after 15 minutes without visitors, and the next visit waits about a minute. The nightly LeetCode sync then runs when the server wakes. For the whole batch, change `plan` to `0.5c-512mb` ($7 a month) so it stays awake.

Pick the same region for the server and the database. Every page asks the database several things in a row, and each one makes the trip between the two regions.

## 4. First-time data

On your laptop, with Node 22, put the production `MONGO_URL` in `server/.env`, then:

```bash
cd server
npm ci
npm run seed                                        # practice sheets and company questions
npm run set-role -- you@nst.rishihood.edu.in admin  # after you have signed in once
npm run set-role -- second.admin@nst.rishihood.edu.in admin
```

Remove the production `MONGO_URL` from your laptop afterwards. Love Babbar and Striver A2Z aren't bundled, so those two sheets don't appear on a new database.

## 5. Check it

Open **Admin**, then **Setup**. Every line should be green. The last line shows your own IP address as the server sees it. If it differs from what a "what is my IP" site shows, change `TRUST_PROXY_HOPS`; otherwise everyone shares one rate limit.

Then sign in on an iPhone, verify a real LeetCode account, and take one student from sign-up to an approved milestone.

## 6. Bring students in

1. **Admin**, then **Students**, then **Upload student list**.
2. In **Who can join**, look through the accounts that aren't on the list, add any who should be, then press **Allow only my list**. **Open to every batch** undoes it.
3. Start with one group of 10 to 15 for a few days, then invite everyone.
4. **Copy emails** under "Not joined yet" gives you who to remind.

## Room for 600 students

Measured on 25 December 2026 with 600 made-up students, 60 ms between server and database, and LeetCode faked.

| Limit | Free | Enough for |
|---|---|---|
| Server CPU | 0.1 of a core on `free`, 0.5 on `0.5c-512mb` | About 50 students arriving per minute on `free`. 300 in 30 seconds worked on `0.5c-512mb` |
| Database calls | 100 a second on a free Atlas cluster | About 3 students arriving per second, a home page and a profile each |
| Database size | 0.5 GB | 600 students take about 30 MB |
| Traffic | 5 GB a month on Render | About 14,000 first visits; later visits are far smaller |

- LeetCode and Codeforces see everyone as one caller, so all calls to each go through one queue (`server/src/utils/lane.js`). If LeetCode still refuses, the nightly sync stops and tries again every 30 minutes. Raise `LEETCODE_GAP_MS` if **Setup** keeps showing that.
- Everyone on campus Wi-Fi can share one IP address, so limits before sign-in are per address and wide (`API_IP_RATE_LIMIT`); after sign-in each student has their own.
- Run one server. The queues, the short caches and the rate limits live in its memory, so a second one would need them moved to a shared store such as Redis.

## Keeping it running

- **Backups:** free Atlas clusters aren't backed up by default. Once a week, run `mongodump --uri "$MONGO_URL"` and keep the file private. Awards and scores exist nowhere else.
- **Alerts:** GitHub looks at the live site once an hour and after each deployment (`.github/workflows/site-watch.yml`) and emails the repository owner when it is down for 10 minutes, the nightly update hasn't finished for 36 hours or is failing, a merge isn't live after an hour, Google sign-in is broken, or a visitor can read a private page. It can't sign in, so marks shown to a signed-in classmate are only checked before deploying, by the tests. Each alert is an issue that closes itself when the problem is gone. To check that the email arrives: **Actions**, **Site watch**, **Run workflow**, tick **Send a test alert**. GitHub switches the watch off after 60 days without activity in the repository; **Enable workflow** on the same page turns it on again. Optional: to be told if the watch itself stops, create a check at healthchecks.io (period 1 hour, grace 6 hours) and save its ping address as the repository secret `WATCH_HEARTBEAT_URL`.
- **Updates:** a merge to `main` deploys by itself once CI passes. CI also builds and starts the site from `render.yaml` on a throwaway database and opens every page in Chrome (`npm run test:release` in `server`). When you add a setting marked `sync: false`, enter it in Render before merging. If a deploy misbehaves, roll back from the service's Events page in Render.
- **Existing database:** if it was seeded before 22 December 2026, run `npm run migrate:milestone-mocks -- --apply` once.
