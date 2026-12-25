import React, { useState } from "react";
import Leaderboard from "./Leaderboard";
import PodLeaderboard from "./PodLeaderboard";
import Tabs from "../../Tabs";
import { useLeaderboard } from "../../hooks/useLeaderboard";

const tabs = [
  {
    id: "totalQuestions",
    label: "Total Questions",
    valueLabel: "Questions",
  },
  {
    id: "leetcodeRating",
    label: "Leetcode Rating",
    valueLabel: "rating",
  },
  {
    id: "codeforcesRating",
    label: "Codeforces Rating",
    valueLabel: "rating",
  },
];

const roomTabs = [...tabs, {
  id: "contestPoints",
  label: "Contest Points",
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
  const activeTab = availableTabs.find((t) => t.id === selectedTab);

  const { entries, page, loading, error, hasMore, nextPage, prevPage } =
    useLeaderboard({ scope, roomId, metric: selectedTab, limit: 20 });

  return (
    <div className="pt-8">
      <Tabs label="Rank by" tabs={availableTabs} value={selectedTab} onChange={setSelectedTab} className="mb-6" />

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
          className="px-4 py-2 rounded-lg bg-card text-muted-foreground
                     disabled:opacity-30 hover:text-foreground transition-all cursor-pointer"
        >
          ← Prev
        </button>
        <span className="text-muted-foreground text-sm">Page {page}</span>
        <button
          onClick={nextPage}
          disabled={!hasMore || loading}
          className="px-4 py-2 rounded-lg bg-card text-muted-foreground
                     disabled:opacity-30 hover:text-foreground transition-all cursor-pointer"
        >
          Next →
        </button>
      </div>
    </div>
  );
}

export default Community;
