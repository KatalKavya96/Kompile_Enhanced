import { ApiError } from "../utils/api-error.js";
import axios from "axios";
import { createLane, isBusy } from "../utils/lane.js";

const LEETCODE_API_URL = "https://leetcode.com/graphql";

const LEETCODE_PROFILE_QUERY = `
  query getUserProfile($username: String!) {
    matchedUser(username: $username) {
      username
      submissionCalendar
      profile {
        realName
        ranking
        userAvatar
        countryName
      }
      submitStats {
        acSubmissionNum {
          difficulty
          count
          submissions
        }
      }
      tagProblemCounts {
        advanced    { tagName tagSlug problemsSolved }
        intermediate{ tagName tagSlug problemsSolved }
        fundamental { tagName tagSlug problemsSolved }
      }
    }
    userContestRanking(username: $username) {
      attendedContestsCount
      rating
      globalRanking
      topPercentage
      badge { name }
    }
    userContestRankingHistory(username: $username) {
      attended
      rating
      ranking
      problemsSolved
      totalProblems
      contest { title startTime }
    }
    recentAcSubmissionList(username: $username, limit: 20) {
      id
      title
      titleSlug
      timestamp
    }
  }
`;

const LEETCODE_CALENDAR_QUERY = `
  query getUserCalendar($username: String!) {
    matchedUser(username: $username) {
      userCalendar {
        activeYears
        streak
        totalActiveDays
        submissionCalendar
      }
    }
  }
`;

const leetcodeClient = axios.create({
  baseURL: LEETCODE_API_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
    Referer: "https://leetcode.com",
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  },
});

// LeetCode publishes no limit, so this is a guess on the careful side.
const leetcodeLane = createLane({
  site: "LeetCode",
  gapMs: Number(process.env.LEETCODE_GAP_MS ?? 250),
  concurrency: 4,
  maxWaiting: 80,
  isRefusal: (err) => [403, 429].includes(err?.response?.status),
});
const askLeetcode = (query, variables, options) =>
  leetcodeLane(() => leetcodeClient.post("", { query, variables }), options);

const LEETCODE_OWNERSHIP_QUERY = `
  query ownership($username: String!) {
    matchedUser(username: $username) {
      username
      profile { aboutMe realName }
    }
  }
`;

// Reads the fields a student can edit on their own LeetCode profile, so we can
// check that the verification code is there. Returns the canonical username.
export const fetchLeetcodeOwnershipProfile = async (username) => {
  const response = await askLeetcode(LEETCODE_OWNERSHIP_QUERY, { username })
    .catch((err) => {
      if (isBusy(err)) throw err;
      throw new ApiError(502, "LeetCode is unavailable. Try again shortly.");
    });
  const user = response.data?.data?.matchedUser;
  if (!user) throw new ApiError(404, "LeetCode user not found");
  return {
    username: user.username,
    aboutMe: user.profile?.aboutMe || "",
    realName: user.profile?.realName || "",
  };
};

// Students waiting to be verified are asked about together: everyone who checks
// within the same second shares one request, so a full classroom doesn't use up
// the calls that keep everybody's numbers up to date.
const SHARE_MS = Number(process.env.LEETCODE_SHARE_MS ?? 1000);
const MAX_SHARED = 20;
let sharing = null; // { usernames: Set, answer: Promise }

async function askSubmissions(usernames) {
  const query = `query recentSubmissions(${usernames.map((_, i) => `$u${i}: String!`)}) {
    ${usernames.map((_, i) => `
      user${i}: matchedUser(username: $u${i}) { username }
      list${i}: recentSubmissionList(username: $u${i}, limit: 20) { titleSlug timestamp }`).join("")}
  }`;
  const response = await askLeetcode(query, Object.fromEntries(usernames.map((name, i) => [`u${i}`, name])))
    .catch((err) => { throw isBusy(err) ? err : new ApiError(502, "LeetCode is unavailable. Try again shortly."); });
  const data = response.data?.data;
  if (!data) throw new ApiError(502, "LeetCode sent an unreadable answer");
  return new Map(usernames.map((name, i) => [name, { user: data[`user${i}`], submissions: data[`list${i}`] }]));
}

// An account's latest submissions, right or wrong, and its canonical username.
export const fetchLeetcodeSubmissions = async (username) => {
  if (!sharing || (sharing.usernames.size >= MAX_SHARED && !sharing.usernames.has(username))) {
    const group = { usernames: new Set() };
    group.answer = new Promise((resolve) => { setTimeout(resolve, SHARE_MS); }).then(() => {
      if (sharing === group) sharing = null;
      return askSubmissions([...group.usernames]);
    });
    sharing = group;
  }
  const { usernames, answer } = sharing;
  usernames.add(username);
  const { user, submissions } = (await answer).get(username);
  if (!user) throw new ApiError(404, "LeetCode user not found");
  if (!Array.isArray(submissions)) throw new ApiError(502, "LeetCode could not return recent submissions.");
  return { username: user.username, submissions };
};

export const fetchRecentLeetcodeAccepted = async (username, limit = 10) => {
  const query = `
    query recentAccepted($username: String!, $limit: Int!) {
      recentAcSubmissionList(username: $username, limit: $limit) {
        id
        titleSlug
        timestamp
      }
    }
  `;
  const response = await askLeetcode(query, { username, limit })
    .catch((err) => { throw isBusy(err) ? err : new ApiError(502, "LeetCode is unavailable. Try again shortly."); });
  const submissions = response.data?.data?.recentAcSubmissionList;
  if (!Array.isArray(submissions)) {
    throw new ApiError(502, "LeetCode could not return recent accepted submissions.");
  }
  return submissions;
};

export const fetchLeetcodeRawData = async (username, options) => {
  let response;
  try {
    response = await askLeetcode(LEETCODE_PROFILE_QUERY, { username }, options);
  } catch (err) {
    if (isBusy(err)) throw err;
    if (err.response) {
      throw new ApiError(
        502,
        `LeetCode API request failed with status ${err.response.status}`,
      );
    }
    throw new ApiError(502, "LeetCode API request failed");
  }

  const { data } = response;
  if (!data?.data) throw new ApiError(502, "LeetCode sent an unreadable answer");
  if (!data.data.matchedUser) {
    throw new ApiError(404, "LeetCode user not found");
  }

  const user = data.data.matchedUser;

  // Fetch calendar separately so permission restrictions on userCalendar don't break profile fetching
  try {
    const calendarRes = await askLeetcode(LEETCODE_CALENDAR_QUERY, { username }, options);
    if (calendarRes.data.data?.matchedUser?.userCalendar) {
      user.userCalendar = calendarRes.data.data.matchedUser.userCalendar;
    }
  } catch (err) {
    console.log(`Calendar data restricted for LeetCode user ${username}`);
  }

  if (!user.userCalendar) {
    user.userCalendar = {
      activeYears: [],
      streak: 0,
      totalActiveDays: 0,
      submissionCalendar: "{}",
    };
  }

  return {
    user,
    contest: data.data.userContestRanking,
    contestHistory: data.data.userContestRankingHistory || [],
    recentSubmissions: data.data.recentAcSubmissionList || [],
  };
};

const LEETCODE_CONTESTS_QUERY = `
  query contests {
    topTwoContests { title titleSlug startTime duration }
    pastContests(pageNo: 1, numPerPage: 15) {
      data { title titleSlug startTime duration }
    }
  }
`;

// The two contests LeetCode has announced next, and the last few it held.
export const fetchLeetcodeContests = async () => {
  const response = await askLeetcode(LEETCODE_CONTESTS_QUERY, {}, { inBackground: true })
    .catch((err) => { throw isBusy(err) ? err : new ApiError(502, "LeetCode is unavailable. Try again shortly."); });
  const { topTwoContests, pastContests } = response.data?.data ?? {};
  const contests = [...(topTwoContests ?? []), ...(pastContests?.data ?? [])]
    .filter((c) => c?.title && c.titleSlug && c.startTime > 0 && c.duration > 0);
  if (!contests.length) throw new ApiError(502, "LeetCode could not return its contests.");
  return contests;
};
