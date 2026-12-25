// LeetCode's contest badges, lowest first. It gives them by percentile (top 25%
// and top 5% of users rated 1600 or more), so no fixed rating stands for one.
// It shows only the highest a user holds and removes it when their rating drops.
export const CONTEST_BADGES = ["Knight", "Guardian"];

// 0 means no badge.
export const badgeRank = (name) => CONTEST_BADGES.indexOf(name) + 1;
export const badgeName = (rank) => CONTEST_BADGES[rank - 1] ?? null;
