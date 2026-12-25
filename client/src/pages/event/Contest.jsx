import Navbar from "../../components/Navbar";
import { useState, useEffect } from "react";
import { getContests } from "../../api/events.api";
import Calendar from "../../components/Calendar";
import ContestCard from "../../components/ContestCard";
import PageHeader from "../../components/PageHeader";

export default function Contest() {
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    async function fetchContests() {
      try {
        setLoading(true);
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const monthEnd = new Date(
          now.getFullYear(),
          now.getMonth() + 2,
          0,
          23,
          59,
          59,
        );

        const list = await getContests({
          start: monthStart.toISOString(),
          end: monthEnd.toISOString(),
          platforms: "leetcode", // the only contests shown for now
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
  }, []);

  const upcoming = contests.filter((c) => new Date(c.end) > new Date());

  return (
    <div className="bg-background min-h-screen text-foreground flex flex-col font-sans">
      <Navbar />

      {/* main content container */}
      <div className="flex-1 pt-[112px] px-4 md:px-10 pb-12 max-w-[1600px] w-full mx-auto flex flex-col">
        <PageHeader title="Contests" text="LeetCode contests, in India time" />

        <div className="mt-4 flex w-full gap-6 items-stretch xl:h-[calc(100vh-240px)] xl:min-h-[600px] max-xl:flex-col-reverse">
          <div className="flex w-full xl:w-[400px] max-xl:max-h-[32rem] rounded-xl border border-(--panel-edge) bg-card flex-shrink-0 flex-col overflow-hidden h-full">
            <div className="px-7 pt-7 pb-2 flex-shrink-0">
              <h2 className="text-base font-semibold text-muted-foreground">
                Upcoming contests
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-7 pb-5 divide-y divide-border custom-scrollbar">
              {loading ? (
                <div className="flex justify-center items-center h-32">
                  <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-input"></div>
                </div>
              ) : error ? (
                <div className="text-destructive text-sm text-center py-4">
                  {error}
                </div>
              ) : upcoming.length === 0 ? (
                <div className="text-subtle-foreground text-sm text-center py-4">
                  No contest announced yet. New ones show up here once LeetCode announces them.
                </div>
              ) : (
                upcoming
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

          <div className="flex-1 relative h-full max-xl:min-w-0 max-xl:h-[40rem] max-xl:flex-none">
            {loading ? (
              <div className="flex justify-center items-center h-full rounded-xl border border-(--panel-edge) bg-card">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-input"></div>
              </div>
            ) : error ? (
              <div className="flex justify-center items-center h-full rounded-xl border border-(--panel-edge) bg-card text-destructive text-sm">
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
