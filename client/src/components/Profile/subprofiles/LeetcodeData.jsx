import DonutChart from "./../DonutChart.jsx";
import HeatmapComponent from "./../HeatmapComponent.jsx";
import DSATopicChart from "./../DSATopicChart.jsx";
import { Link } from "react-router-dom";
import LeetcodeContestPanel from "./LeetcodeContestPanel.jsx";
import LeetcodeVerifyCard from "../LeetcodeVerifyCard.jsx";
import { Settings } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  LabelList,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

function LeetcodeData({ LeetcodeData, userName, isOwner = false, isVerified = false, onVerified }) {
  if (!userName) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 w-full h-56 bg-background rounded-xl border border-border">
        <img src="/assets/platformLogos/leetcode-logo.png" alt="LeetCode" className="w-10 h-10 opacity-40" />
        <div className="text-center">
          <p className="text-foreground/85 font-medium text-sm mb-1">No LeetCode username set</p>
          {isOwner && <p className="text-subtle-foreground text-xs">Connect your account to track your progress</p>}
        </div>
        {isOwner && (
          <Link
            to="/user_data?tab=platforms"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors"
          >
            <Settings size={14} />
            Add in Settings
          </Link>
        )}
      </div>
    );
  }

  if (!LeetcodeData) {
    return (
      <div className="flex justify-center items-center w-full h-48 bg-card rounded-xl border border-border mb-5 text-muted-foreground">
        No LeetCode profile stats found for this user.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {isOwner && !isVerified && <LeetcodeVerifyCard handle={userName} onVerified={onVerified} />}
      <div className="w-full bg-card rounded-xl border border-border p-3 flex flex-col">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Submission Heatmap
        </h2>
        <div className="w-full flex items-center justify-center overflow-x-auto">
          <HeatmapComponent
            startDate={
              new Date(new Date().setFullYear(new Date().getFullYear() - 1))
            }
            endDate={new Date()}
            values={LeetcodeData?.heatmap || []}
          />
        </div>
      </div>

      <div className="flex gap-3 justify-between w-full items-stretch">
        <div className="w-1/3 bg-card rounded-xl border border-border p-5 text-foreground flex flex-col items-center justify-center">
          <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide text-center">
            Total Questions
          </h1>
          <h1 className="text-4xl font-bold mt-2">
            {LeetcodeData?.stats?.totalQuestions ?? "-"}
          </h1>
        </div>

        <div className="w-1/3 bg-card rounded-xl border border-border p-5 text-foreground flex flex-col items-center justify-center">
          <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide text-center">
            Total Active Days
          </h1>
          <h1 className="text-4xl font-bold mt-2">
            {LeetcodeData?.stats?.activeDays ?? "-"}
          </h1>
        </div>

        <div className="w-1/3 bg-card rounded-xl border border-border p-5 text-foreground flex flex-col">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Languages
          </h2>
          <div className="flex flex-col gap-2 flex-1 justify-center">
            {LeetcodeData?.languages?.slice(0, 3).map((lang) => (
              <div
                key={lang.name}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-foreground/5"
              >
                <span className="text-sm font-medium text-foreground/85">
                  {lang.name}
                </span>
                <span className="text-sm font-bold text-foreground">
                  {lang.count}
                </span>
              </div>
            )) ?? <span className="text-subtle-foreground text-sm">No data</span>}
          </div>
        </div>
      </div>

      <div className="flex gap-3 justify-between w-full">
        <div className="w-1/2 bg-card rounded-xl border border-border p-5 text-foreground flex justify-around items-center">
          <div className="flex flex-col items-center">
            <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Contest Rating
            </h1>
            <h1 className="text-4xl font-bold mt-2 text-brand">
              {LeetcodeData?.stats?.contestRating
                ? Math.round(LeetcodeData.stats.contestRating)
                : "-"}
            </h1>
          </div>
          <div className="w-px h-12 bg-border" />
          <div className="flex flex-col items-center">
            <h1 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Contests Attended
            </h1>
            <h1 className="text-4xl font-bold mt-2">
              {LeetcodeData?.stats?.contestsAttended ?? "—"}
            </h1>
          </div>
        </div>
        <div className="w-1/2 bg-card rounded-xl border border-border p-5 text-foreground flex flex-col">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">
            DSA Problems Solved
          </h2>
          <div className="flex items-center gap-6 flex-1">
            <DonutChart
              easy={LeetcodeData?.stats.easySolved ?? 0}
              medium={LeetcodeData?.stats.mediumSolved ?? 0}
              hard={LeetcodeData?.stats.hardSolved ?? 0}
            />

            <div className="flex flex-col gap-3 flex-1">
              {[
                {
                  label: "Easy",
                  key: "easySolved",
                  color: "text-success",
                  bg: "bg-success/10",
                },
                {
                  label: "Medium",
                  key: "mediumSolved",
                  color: "text-warning",
                  bg: "bg-warning/10",
                },
                {
                  label: "Hard",
                  key: "hardSolved",
                  color: "text-destructive",
                  bg: "bg-destructive/10",
                },
              ].map(({ label, key, color, bg }) => (
                <div
                  key={label}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg ${bg}`}
                >
                  <span className={`text-sm font-semibold ${color}`}>
                    {label}
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {LeetcodeData?.stats?.[key] ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <LeetcodeContestPanel profile={LeetcodeData} />

      <DSATopicChart allTopicData={LeetcodeData?.topicAnalysis || []} />
    </div>
  );
}

export default LeetcodeData;
