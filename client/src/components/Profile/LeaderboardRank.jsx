import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchPodLeaderboard } from "../../api/leaderboard.api.js";

// The leaderboard only tells students their own place, so other people's
// profiles get the link without a rank.
export default function LeaderboardRank({ showRank }) {
  const [place, setPlace] = useState(null);

  useEffect(() => {
    if (!showRank) return;
    let current = true;
    fetchPodLeaderboard({ page: 1, limit: 1 })
      .then(({ me, total }) => { if (current && me) setPlace({ rank: me.rank, total }); })
      .catch(() => {}); // the link still works without it
    return () => { current = false; };
  }, [showRank]);

  return (
    <Link to="/workspace/community" className="flex items-center justify-between py-6 text-sm text-muted-foreground hover:text-foreground">
      {showRank ? "Leaderboard, all batches" : "Leaderboard"}
      {showRank && place
        ? <span><span className="font-semibold text-foreground">#{place.rank}</span> of {place.total}</span>
        : <ChevronRight size={16} />}
    </Link>
  );
}
