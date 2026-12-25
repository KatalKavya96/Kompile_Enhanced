// Keeps the answer of a read that is the same for every student, so a full
// classroom opening one page asks the database once, not once each. Calls made
// while the first is still loading share it. Only for data that changes rarely;
// callers must not change what they get back.
const TTL_MS = Number(process.env.SHARED_CACHE_MS ?? 60_000);

export function remember(load, ttlMs = TTL_MS) {
  const saved = new Map(); // key -> { until, value: Promise }
  const read = (key) => {
    const hit = saved.get(key);
    if (hit && Date.now() < hit.until) return hit.value;
    const entry = { until: Date.now() + ttlMs, value: Promise.resolve(load(key)) };
    saved.set(key, entry);
    // A failure is never an answer: the next caller tries again.
    entry.value.catch(() => { if (saved.get(key) === entry) saved.delete(key); });
    return entry.value;
  };
  read.clear = () => saved.clear();
  return read;
}
