import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchPodLeaderboard } from "../../api/leaderboard.api.js";

// The leaderboard only tells students their own place, so other people's
// profiles get the link without a rank.
export default function LeaderboardRank({ showRank }) {
  const [place, setPlace] = useState(null);

  useEffect(() => {
    if (!showRank) return;
    let current = true;
    fetchPodLeaderboard({ metric: "questions", page: 1, limit: 1 })
      .then(({ me, total }) => { if (current && me) setPlace({ rank: me.rank, total }); })
      .catch(() => {}); // the link still works without it
    return () => { current = false; };
  }, [showRank]);

  return (
    <div className="py-4">
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Leaderboard</h2>
      {showRank && place && (
        <div className="mb-3 rounded-lg bg-foreground/5 p-3 text-center">
          <p className="text-xs text-muted-foreground">Rank by questions solved</p>
          <p className="mt-1 flex items-center justify-center gap-2 text-2xl font-bold">
            <Trophy size={20} className="text-warning" /> {place.rank}
            <span className="text-sm font-medium text-subtle-foreground">of {place.total}</span>
          </p>
        </div>
      )}
      <Link to="/workspace/community" className="block rounded-lg bg-primary py-2.5 text-center text-sm font-semibold text-primary-foreground hover:bg-primary-hover">
        View leaderboard
      </Link>
    </div>
  );
}
