import { ApiError } from "./api-error.js";

const MAX_PAUSE_MS = 15 * 60 * 1000;

export const isBusy = (err) => err?.code === "UPSTREAM_BUSY";

// All calls to one outside site go through one lane, because that site sees 600
// students as a single caller. The lane spaces calls out, lets a waiting
// student go before the nightly job, and when the site says "too many requests"
// it stops calling for a while instead of making things worse.
export function createLane({ site, gapMs, concurrency = 1, maxWaiting = 50, pauseMs = 30_000, isRefusal }) {
  const students = [];
  const background = [];
  let active = 0;
  let nextStart = 0;
  let pausedUntil = 0;
  let refusals = 0;
  let timer = null;

  const busy = () => {
    const err = new ApiError(503, `${site} is busy. Try again in a few minutes.`);
    err.code = "UPSTREAM_BUSY";
    return err;
  };

  function refused() {
    refusals += 1;
    pausedUntil = Date.now() + Math.min(pauseMs * 2 ** (refusals - 1), MAX_PAUSE_MS);
    for (const { reject } of [...students.splice(0), ...background.splice(0)]) reject(busy());
  }

  async function start({ call, resolve, reject }) {
    active += 1;
    nextStart = Date.now() + gapMs;
    try {
      resolve(await call());
      refusals = 0;
    } catch (err) {
      if (isRefusal(err)) {
        // Calls already under way when the first one was refused don't count again.
        if (Date.now() >= pausedUntil) refused();
        reject(busy());
      } else reject(err);
    } finally {
      active -= 1;
      pump();
    }
  }

  function pump() {
    while (!timer && active < concurrency && (students.length || background.length)) {
      const wait = nextStart - Date.now();
      if (wait > 0) {
        timer = setTimeout(() => { timer = null; pump(); }, wait);
        return;
      }
      start(students.shift() ?? background.shift());
    }
  }

  return (call, { inBackground = false } = {}) =>
    new Promise((resolve, reject) => {
      const full = !inBackground && students.length >= maxWaiting;
      if (full || Date.now() < pausedUntil) return reject(busy());
      (inBackground ? background : students).push({ call, resolve, reject });
      pump();
    });
}
