import { ContestEvent } from "../models/contestEvent.models.js";
import { fetchLeetcodeContests } from "./leetcode.service.js";

// Contests are only added or corrected, never cleared, so when LeetCode doesn't
// answer the calendar keeps showing the last ones it gave us.
export const fetchAndStoreContests = async () => {
  const contests = await fetchLeetcodeContests();
  await ContestEvent.bulkWrite(
    contests.map(({ title, titleSlug, startTime, duration }) => ({
      updateOne: {
        filter: { externalId: `leetcode:${titleSlug}` },
        update: {
          $set: {
            event: title,
            resource: "leetcode.com",
            host: "leetcode.com",
            href: `https://leetcode.com/contest/${titleSlug}/`,
            start: new Date(startTime * 1000),
            end: new Date((startTime + duration) * 1000),
            duration,
          },
        },
        upsert: true,
      },
    })),
  );
  console.log(`Contest sync: saved ${contests.length} LeetCode contests`);
  return contests.length;
};
