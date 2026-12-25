export const PLATFORMS = {
  leetcode: {
    name: "LeetCode",
    logo: "/assets/platformLogos/leetcode-logo.png",
    url: (handle) => `https://leetcode.com/u/${encodeURIComponent(handle)}`,
  },
  codeforces: {
    name: "Codeforces",
    logo: "/assets/platformLogos/codeforces-logo.png",
    url: (handle) => `https://codeforces.com/profile/${encodeURIComponent(handle)}`,
  },
};

const difficulty = (stats) => [
  { label: "Easy", count: stats.easySolved || 0, color: "var(--success)" },
  { label: "Medium", count: stats.mediumSolved || 0, color: "var(--warning)" },
  { label: "Hard", count: stats.hardSolved || 0, color: "var(--destructive)" },
];

function contestSummary(key, profile) {
  const { stats } = profile;
  const rating = stats.contestRating ? Math.round(stats.contestRating) : null;
  const facts = key === "leetcode"
    ? [
        ["Global contest rank", stats.globalRanking?.toLocaleString()],
        ["Top", stats.topPercentage != null ? `${stats.topPercentage}%` : null],
        ["Problem rank", stats.ranking?.toLocaleString()],
      ].filter(([, value]) => value)
    : [];
  return {
    key,
    rating,
    peak: profile.peakRating,
    title: profile.contestBadge,
    facts,
  };
}

// Turns the stored profiles into what the cards show, for one platform or for
// all of them, so every view is the same page with different numbers.
export function buildView({ selected, allStats, profiles }) {
  const linked = Object.keys(PLATFORMS).filter((key) => profiles[key]?.stats);
  const shown = selected === "all" ? linked : linked.filter((key) => key === selected);
  const one = selected === "all" ? null : profiles[selected];

  return {
    questions: one ? one.stats?.totalQuestions : allStats?.totalQuestions,
    activeDays: one ? one.stats?.activeDays : allStats?.totalActiveDays,
    heatmap: (one ? one.heatmap : allStats?.heatmap) || [],
    topics: (one ? one.topicAnalysis : allStats?.topicAnalysis) || [],
    languages: (one ? one.languages : allStats?.languages) || [],
    contests: shown.map((key) => ({ key, count: profiles[key].stats.contestsAttended || 0 })),
    rankings: shown.map((key) => contestSummary(key, profiles[key])),
    ratings: shown
      .map((key) => ({ key, history: profiles[key].contestHistory || [] }))
      .filter(({ history }) => history.length > 1),
    distribution: shown.map((key) => ({
      key,
      total: profiles[key].stats.totalQuestions || 0,
      segments: difficulty(profiles[key].stats),
    })),
    badges: shown.flatMap((key) => profiles[key].badges || []),
  };
}
