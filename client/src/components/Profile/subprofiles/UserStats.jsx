import { Link } from "react-router-dom";
import { AlertTriangle, Settings } from "lucide-react";
import DonutChart from "./../DonutChart.jsx";
import HeatmapComponent from "./../HeatmapComponent.jsx";
import DSATopicChart from "./../DSATopicChart.jsx";

function UserStats({ allStats, showTopicAnalysis = true, noPlatformsLinked = false, isOwner = false }) {
  return (
    <>
      <div className="flex flex-col gap-3">
       
        {noPlatformsLinked && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-brand/40 bg-brand/8 px-5 py-4">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-brand mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-foreground mb-0.5">No platforms connected</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  No LeetCode or Codeforces username set.
                  {isOwner && " Add your usernames to track your progress."}
                </p>
              </div>
            </div>
            {isOwner && (
              <Link
                to="/user_data?tab=platforms"
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors shrink-0"
              >
                <Settings size={14} />
                Add in Settings
              </Link>
            )}
          </div>
        )}

        <div className="w-full bg-card rounded-xl border border-border p-3 flex flex-col">
          <h2 className="text-sm font-semibold text-brand uppercase tracking-wide mb-2">
            My Consistency
          </h2>
          <div className="w-full flex items-center justify-center overflow-x-auto">
            <HeatmapComponent
              startDate={
                new Date(new Date().setFullYear(new Date().getFullYear() - 1))
              }
              endDate={new Date()}
              values={allStats?.heatmap || []}
            />
          </div>
        </div>

        {/* Totals and languages: stacked on mobile, side by side on md+ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
          {/* Total Questions + Total Active Days */}
          <div className="bg-card rounded-xl border border-border p-5 text-foreground flex flex-col items-center justify-center gap-4">
            <div className="flex flex-col items-center">
              <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide text-center">
                Total Questions
              </h1>
              <h1 className="text-4xl font-bold mt-1">
                {allStats?.totalQuestions ?? "-"}
              </h1>
            </div>
            <div className="w-full h-px bg-border" />
            <div className="flex flex-col items-center">
              <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide text-center">
                Total Active Days
              </h1>
              <h1 className="text-4xl font-bold mt-1">
                {allStats?.totalActiveDays ?? "-"}
              </h1>
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border p-5 text-foreground flex flex-col min-h-0">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 shrink-0">
              Languages
            </h2>
            <div
              className="flex flex-col gap-2 overflow-y-auto pr-1"
              style={{
                maxHeight: "160px",
                scrollbarWidth: "thin",
                scrollbarColor: "var(--border) transparent",
              }}
            >
              {allStats?.languages?.slice().map((lang) => (
                <div
                  key={lang.name}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-foreground/5 shrink-0"
                >
                  <span className="text-sm font-medium text-foreground/85 truncate mr-2">
                    {lang.name}
                  </span>
                  <span className="text-sm font-bold text-foreground shrink-0">
                    {lang.count}
                  </span>
                </div>
              )) ?? <span className="text-subtle-foreground text-sm">No data</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
          <div className="bg-card rounded-xl border border-border p-5 text-foreground flex flex-col 2xl:flex-row gap-5 items-center">
            <div className="flex flex-col items-center justify-center shrink-0 2xl:pr-5 2xl:border-r border-border pb-3 2xl:pb-0 border-b 2xl:border-b-0 w-full 2xl:w-auto">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide text-center whitespace-nowrap">
                Total Contests
              </h2>
              <span className="text-5xl font-bold mt-2">
                {allStats?.contests?.totalAttended ?? "-"}
              </span>
            </div>
            <div className="flex flex-col gap-2 flex-1 w-full">
              {(allStats?.contests?.byPlatform ?? []).map((item) => {
                const platformKey = item.platform?.toLowerCase();
                const logoMap = {
                  leetcode: "/assets/platformLogos/leetcode-logo.png",
                  codeforces: "/assets/platformLogos/codeforces-logo.png",
                  geeksforgeeks: "/assets/platformLogos/GeeksForGeeks.png",
                };
                const logo = logoMap[platformKey];
                const displayName =
                  platformKey === "leetcode"
                    ? "LeetCode"
                    : platformKey === "codeforces"
                      ? "CodeForces"
                      : platformKey === "codechef"
                        ? "CodeChef"
                        : platformKey === "geeksforgeeks"
                          ? "GeeksForGeeks"
                          : item.platform;
                return (
                  <div
                    key={item._id || item.platform}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-foreground/5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {logo ? (
                        <img
                          src={logo}
                          alt={displayName}
                          className="w-5 h-5 object-contain rounded-sm shrink-0"
                        />
                      ) : (
                        <span className="text-lg leading-none shrink-0">
                          👨‍🍳
                        </span>
                      )}
                      <span className="text-sm font-medium text-foreground/85 truncate">
                        {displayName}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-foreground shrink-0 ml-2">
                      {item.attended}
                    </span>
                  </div>
                );
              })}
              {(!allStats?.contests?.byPlatform ||
                allStats.contests.byPlatform.length === 0) && (
                <span className="text-subtle-foreground text-sm">No data</span>
              )}
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border p-5 text-foreground flex flex-col">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">
              Problems Solved
            </h2>
            <div className="flex items-center gap-6 flex-1">
              <DonutChart
                easy={allStats?.difficulty?.easy ?? 0}
                medium={allStats?.difficulty?.medium ?? 0}
                hard={allStats?.difficulty?.hard ?? 0}
              />
              <div className="flex flex-col gap-3 flex-1">
                {[
                  {
                    label: "Easy",
                    color: "text-success",
                    bg: "bg-success/10",
                  },
                  {
                    label: "Medium",
                    color: "text-warning",
                    bg: "bg-warning/10",
                  },
                  { label: "Hard", color: "text-destructive", bg: "bg-destructive/10" },
                ].map(({ label, color, bg }) => (
                  <div
                    key={label}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg ${bg}`}
                  >
                    <span className={`text-sm font-semibold ${color}`}>
                      {label}
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {allStats?.difficulty?.[label.toLowerCase()] ?? "-"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {showTopicAnalysis && (
          <DSATopicChart allTopicData={allStats?.topicAnalysis || []} />
        )}
      </div>
    </>
  );
}

export default UserStats;
