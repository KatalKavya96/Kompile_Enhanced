// A student who has set up their account but not verified LeetCode yet.
export const needsVerification = (user) =>
  Boolean(user.email) && !user.notOnList && user.role !== "admin" && user.onboardingComplete && !user.platform_data?.leetcode?.isVerified;

export const isVerified = (user) => Boolean(user.email && user.platform_data?.leetcode?.isVerified);

// How long to wait before asking again whether the student has submitted. They
// can't see our page while they are on LeetCode, so it asks less often then, and
// even less once they have been away for a few minutes.
export function nextCheckIn({ hidden, waitedMs }) {
  if (!hidden) return 8_000;
  return waitedMs < 3 * 60_000 ? 15_000 : 30_000;
}

// Asking again can't fix these: signed out, wrong username, taken or out of time.
export const endsChecking = (status) => [400, 401, 403, 404, 409, 410].includes(status);
