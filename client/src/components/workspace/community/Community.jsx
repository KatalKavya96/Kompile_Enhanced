import React, { useState } from "react";
import { LayoutList, Diamond, Trophy, Zap } from "lucide-react";
import Leaderboard from "./Leaderboard";
import PodLeaderboard from "./PodLeaderboard";
import { useLeaderboard } from "../../hooks/useLeaderboard";

const tabs = [
  {
    key: "totalQuestions",
    label: "Total Questions",
    icon: LayoutList,
    valueLabel: "Questions",
  },
  {
    key: "leetcodeRating",
    label: "Leetcode Rating",
    icon: Diamond,
    valueLabel: "LC Rating",
  },
  {
    key: "codeforcesRating",
    label: "Codeforces Rating",
    icon: Zap,
    valueLabel: "CF Rating",
  },
];

const roomTabs = [...tabs, {
  key: "contestPoints",
  label: "Contest Points",
  icon: Trophy,
  valueLabel: "Points",
}];

// Global view: the pod leaderboard (verified accounts, batch and milestone
// filters). Rooms keep their own member leaderboard.
function Community({ roomId = null }) {
  if (!roomId) return <PodLeaderboard />;
  return <RoomLeaderboard roomId={roomId} />;
}

function RoomLeaderboard({ roomId }) {
  const scope = "room";
  const [selectedTab, setSelectedTab] = useState("totalQuestions");

  const availableTabs = roomTabs;
  const activeTab = availableTabs.find((t) => t.key === selectedTab);

  const { entries, page, loading, error, hasMore, nextPage, prevPage } =
    useLeaderboard({ scope, roomId, metric: selectedTab, limit: 20 });

  return (
    <div className="p-6 max-sm:px-0">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-foreground">Leaderboard</h1>

        <div className="flex flex-wrap items-center gap-2">
          {availableTabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              aria-pressed={selectedTab === key}
              onClick={() => setSelectedTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
                selectedTab === key
                  ? "bg-primary text-primary-foreground shadow-lg"
                  : "bg-card border border-border text-muted-foreground hover:border-input hover:text-foreground"
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <Leaderboard
        data={entries}
        valueLabel={activeTab?.valueLabel ?? "Score"}
        loading={loading}
        error={error}
      />

      {/* Pagination */}
      <div className="flex items-center justify-center gap-4 mt-6">
        <button
          onClick={prevPage}
          disabled={page <= 1 || loading}
          className="px-4 py-2 rounded-lg bg-card border border-border text-muted-foreground
                     disabled:opacity-30 hover:border-input hover:text-foreground transition-all cursor-pointer"
        >
          ← Prev
        </button>
        <span className="text-muted-foreground text-sm">Page {page}</span>
        <button
          onClick={nextPage}
          disabled={!hasMore || loading}
          className="px-4 py-2 rounded-lg bg-card border border-border text-muted-foreground
                     disabled:opacity-30 hover:border-input hover:text-foreground transition-all cursor-pointer"
        >
          Next →
        </button>
      </div>
    </div>
  );
}

export default Community;
