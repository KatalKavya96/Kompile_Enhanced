export const transformLeetcodeResponse = ({
  user,
  contest,
  contestHistory = [],
  recentSubmissions = [],
}) => {
  const acStats = user.submitStats?.acSubmissionNum || [];

  const getCount = (difficulty) =>
    acStats.find((s) => s.difficulty === difficulty)?.count || 0;

  const totalQuestions = getCount("All");
  const easySolved = getCount("Easy");
  const mediumSolved = getCount("Medium");
  const hardSolved = getCount("Hard");

  const tagBuckets = user.tagProblemCounts || {};
  const allTags = [
    ...(tagBuckets.fundamental || []),
    ...(tagBuckets.intermediate || []),
    ...(tagBuckets.advanced || []),
  ];

  const topicAnalysis = allTags
    .filter((t) => t.problemsSolved > 0)
    .sort((a, b) => b.problemsSolved - a.problemsSolved)
    .map((t) => ({ topic: t.tagName, count: t.problemsSolved }));

 
  const rawCalendar =
    user.submissionCalendar || user.userCalendar?.submissionCalendar;

  let calendarEntries = [];
  if (rawCalendar) {
    try {
      const parsed =
        typeof rawCalendar === "string" ? JSON.parse(rawCalendar) : rawCalendar;
      calendarEntries = Object.entries(parsed);
    } catch (e) {
      console.error("Error parsing submissionCalendar:", e);
    }
  }

  const heatmap = calendarEntries.map(([ts, count]) => ({
    date: new Date(Number(ts) * 1000),
    count: Number(count) || 0,
  }));

  const activeDays =
    user.userCalendar?.totalActiveDays || calendarEntries.length || 0;

  const languages = (user.languageProblemCount || [])
    .filter((l) => l.problemsSolved > 0)
    .sort((a, b) => b.problemsSolved - a.problemsSolved)
    .map((l) => ({ name: l.languageName, count: l.problemsSolved }));

  const recentAcSubmissions = recentSubmissions.map((s) => ({
    id: s.id,
    title: s.title,
    titleSlug: s.titleSlug,
    solvedAt: new Date(Number(s.timestamp) * 1000),
  }));

  const history = (contestHistory || [])
    .filter((h) => h?.attended && Number.isFinite(Number(h.rating)))
    .map((h) => ({
      title: h.contest?.title || "",
      startTime: new Date(Number(h.contest?.startTime) * 1000),
      rating: Math.round(Number(h.rating)),
      ranking: Number(h.ranking) || null,
      problemsSolved: Number(h.problemsSolved) || 0,
      totalProblems: Number(h.totalProblems) || 0,
    }));

  const ratings = history.map((h) => h.rating);
  if (Number.isFinite(Number(contest?.rating))) ratings.push(Math.round(Number(contest.rating)));
  const peakRating = ratings.length ? Math.max(...ratings) : null;

  const badges = (user.badges || []).map((b) => ({
    id: String(b.id ?? ""),
    name: b.displayName || "",
    icon: b.icon?.startsWith("/") ? `https://leetcode.com${b.icon}` : b.icon || "",
    earnedAt: b.creationDate ? new Date(b.creationDate) : null,
  }));

  return {
    peakRating,
    contestBadge: contest?.badge?.name || null,
    badges,
    contestHistory: history,
    profileUrl: `https://leetcode.com/${user.username}`,
    avatarUrl: user.profile?.userAvatar || null,
    stats: {
      totalQuestions,
      easySolved,
      mediumSolved,
      hardSolved,
      activeDays,
      contestRating: contest?.rating ?? null,
      contestsAttended: contest?.attendedContestsCount || 0,
      globalRanking: contest?.globalRanking ?? null,
      topPercentage: contest?.topPercentage ?? null,
      ranking: user.profile?.ranking ?? null,
    },
    topicAnalysis,
    languages,
    heatmap,
    recentAcSubmissions,
  };
};
