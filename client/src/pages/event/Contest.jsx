import Navbar from "../../components/Navbar";
import { useState, useEffect } from "react";
import { getContests } from "../../api/events.api";
import Calendar from "../../components/Calendar";
import ContestCard from "../../components/ContestCard";

// The pod tracks LeetCode first; Codeforces and CodeChef are optional.
const PLATFORM_FILTERS = [
  { key: "pod", label: "LeetCode, CF, CodeChef", value: "leetcode,codeforces,codechef" },
  { key: "leetcode", label: "LeetCode", value: "leetcode" },
  { key: "codeforces", label: "Codeforces", value: "codeforces" },
  { key: "codechef", label: "CodeChef", value: "codechef" },
  { key: "all", label: "All", value: null },
];

export default function Contest() {
  const [platform, setPlatform] = useState("pod");
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    async function fetchContests() {
      try {
        setLoading(true);
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(
          now.getFullYear(),
          now.getMonth() + 2,
          0,
          23,
          59,
          59,
        );

        const platforms = PLATFORM_FILTERS.find((p) => p.key === platform)?.value;
        const list = await getContests({
          start: monthStart.toISOString(),
          end: monthEnd.toISOString(),
          ...(platforms ? { platforms } : {}),
        });
        if (!current) return;
        setContests(list);
        setError(null);
      } catch (err) {
        if (current) setError(err.response?.data?.message || err.message);
      } finally {
        if (current) setLoading(false);
      }
    }

    fetchContests();
    return () => { current = false; };
  }, [platform]);


  return (
    <div className="bg-background min-h-screen text-foreground flex flex-col font-sans">
      <Navbar />

      {/* main content container */}
      <div className="flex-1 pt-[88px] px-4 md:px-6 pb-6 max-w-[1600px] w-full mx-auto flex flex-col">
        {/* top controls row */}
        <div className="flex flex-col sm:flex-row items-center gap-4 mb-6 relative z-10 w-full">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Platforms">
            {PLATFORM_FILTERS.map((p) => (
              <button
                key={p.key}
                aria-pressed={platform === p.key}
                onClick={() => setPlatform(p.key)}
                className={`px-3 py-1.5 rounded-lg text-sm cursor-pointer transition-colors ${
                  platform === p.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {/* search bar */}
          {/* <div className="flex-1 max-w-md bg-card border border-border rounded-lg px-4 py-2.5 flex items-center shadow-sm">
            <span className="text-subtle-foreground mr-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                fill="currentColor"
                viewBox="0 0 16 16"
              >
                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z" />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Search Contests"
              className="bg-transparent border-none outline-none text-sm w-full text-foreground placeholder-subtle-foreground"
            />
          </div> */}
        </div>

        {/* layout */}
        <div className="flex w-full gap-6 items-stretch xl:h-[calc(100vh-180px)] xl:min-h-[600px] max-xl:flex-col-reverse">
          <div className="flex w-full xl:w-[400px] max-xl:max-h-[32rem] bg-card border border-border rounded-xl flex-shrink-0 flex-col overflow-hidden h-full">
            <div className="p-5 border-b border-border flex-shrink-0">
              <h2 className="text-xl font-bold text-foreground">
                Upcoming Contest
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar scrollbar-thumb-orange-500 scrollbar-track-zinc-800">
              {loading ? (
                <div className="flex justify-center items-center h-32">
                  <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-input"></div>
                </div>
              ) : error ? (
                <div className="text-destructive text-sm text-center py-4">
                  {error}
                </div>
              ) : contests.length === 0 ? (
                <div className="text-subtle-foreground text-sm text-center py-4">
                  No contests available.
                </div>
              ) : (
                contests
                  .filter((contest) => {
                    const toUTC = (t) => (t && !t.endsWith("Z") ? t + "Z" : t);
                    const now = new Date();
                    const endTime = new Date(toUTC(contest.end));
                    const startTime = new Date(toUTC(contest.start));
                    return endTime > now || startTime > now;
                  })
                  .slice(0, 10)
                  .map((contest, index) => (
                    <ContestCard
                      key={index}
                      start={contest.start}
                      end={contest.end}
                      duration={contest.duration}
                      host={contest.host}
                      event={contest.event}
                      href={contest.href}
                    />
                  ))
              )}
            </div>
          </div>

          <div className="flex-1 relative h-full max-xl:min-w-0 max-xl:h-[32rem] max-xl:flex-none">
            {loading ? (
              <div className="flex justify-center items-center h-full bg-card border border-border rounded-xl">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-input"></div>
              </div>
            ) : error ? (
              <div className="flex justify-center items-center h-full bg-card border border-border rounded-xl text-destructive text-sm">
                Failed to load contests: {error}
              </div>
            ) : (
              <Calendar eventInfo={contests} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
