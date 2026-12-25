// A student who has set up their account but not verified LeetCode yet.
export const needsVerification = (user) =>
  Boolean(user.email) && user.role !== "admin" && user.onboardingComplete && !user.platform_data?.leetcode?.isVerified;
