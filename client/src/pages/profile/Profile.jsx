import { useState, useContext, useEffect, useRef } from "react";
import { UserContext } from "../../context/UserContext";
import { Link, useParams } from "react-router-dom";
import LeetcodeVerifyCard from "../../components/Profile/LeetcodeVerifyCard.jsx";
import ProfileStats from "../../components/Profile/stats/ProfileStats.jsx";
import { PLATFORMS, buildView } from "../../components/Profile/stats/platforms.js";
import { MilestoneAverages, MilestoneScores, OaScores } from "../../components/milestones/ScoreSections";
import { isVerified } from "../../lib/verification";
import PodCards from "../../components/Profile/PodCards.jsx";
import ProfileSidebar from "./ProfileSidebar";
import { getBasicInfo } from "../../api/auth.api.js";
import { getUserMilestones } from "../../api/milestones.api.js";
import { toast } from "react-hot-toast";
import {
  getAllUserStats,
  getUserLeetCodeStats,
  getUserCodeForcesStats,
  syncAll,
} from "../../api/platformApi.js";

const syncToastId = "profile-sync";

function readAutoSyncDay(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveAutoSyncDay(key, day) {
  try {
    localStorage.setItem(key, day);
  } catch {
    // The server still enforces the daily limit when storage is unavailable.
  }
}

function Profile() {
  const { username } = useParams();
  const [selected, setSelected] = useState("all"); // "all" or a platform
  const statsRef = useRef(null);
  const { user, isAuthLoading } = useContext(UserContext);
  const [isSyncing, setIsSyncing] = useState(false);
  const [leetcodeData, setLeetCodeData] = useState();
  const [codeforcesData, setCodeforcesData] = useState();
  const [allStats, setAllStats] = useState();
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [milestone, setMilestone] = useState(null);
  const [userData, setUserData] = useState({
    name: "",
    username: "",
    profileImage: "",
    bio: "",
    socialLinks: {
      email: "",
    },
    firstName: "",
    lastName: "",
    graduationYear: "",
    leetcodeUsername: "",
    codeforcesUsername: "",
  });

  const targetUsername = username || user?.username;
  const isOwner =
    Boolean(user?.username) &&
    (!username || username.toLowerCase() === user.username.toLowerCase());

  // Changes when the student verifies while this page is open, which loads it again.
  const ownVerified = isOwner && isVerified(user);

  // The public stats address is cached for a minute, so the owner reads their
  // own one (no name); otherwise Sync would seem to do nothing.
  const statsUsername = isOwner ? undefined : targetUsername;

  const fetchAllStats = async (uname, isCurrent = () => true, { quietly = false } = {}) => {
    if (!quietly) setIsStatsLoading(true);
    try {
      const [allStatsRes, leetcode, codeforces] = await Promise.allSettled([
        getAllUserStats(uname),
        getUserLeetCodeStats(uname, { cached: true }),
        getUserCodeForcesStats(uname, { cached: true }),
      ]);

      if (!isCurrent()) return;
      setAllStats(
        allStatsRes.status === "fulfilled"
          ? allStatsRes.value.data.stats
          : null,
      );
      setLeetCodeData(
        leetcode.status === "fulfilled" ? leetcode.value.data.profile : null,
      );
      setCodeforcesData(
        codeforces.status === "fulfilled"
          ? codeforces.value.data.profile
          : null,
      );
    } finally {
      if (isCurrent()) setIsStatsLoading(false);
    }
  };

  const handleSyncAll = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const response = await syncAll();
      if (response.data?.failed) toast.error(response.message, { id: syncToastId });
      else toast.success(response.message || "All profiles synced successfully", { id: syncToastId });
      await fetchAllStats(statsUsername);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to sync profiles", { id: syncToastId });
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchBasicInfo = async (uname, isCurrent) => {
    try {
      const response = await getBasicInfo(uname);

      if (!isCurrent()) return;
      const userObj = response.data.user;
      const names = (userObj.fullname || "").split(" ");

      const leetcodeEntry = userObj.connectedPlatforms?.find(
        (item) => item.platform === "leetcode",
      );
      const leetcodeUsername = leetcodeEntry?.username || "";
      const leetcodeVerified = Boolean(leetcodeEntry?.isVerified);

      const codeforcesUsername =
        userObj.connectedPlatforms?.find(
          (item) => item.platform === "codeforces",
        )?.username || "";

      const firstName = names[0] || "";
      const lastName = names.slice(1).join(" ");

      setUserData({
        name: `${firstName} ${lastName}`.trim() || userObj.username || "User",
        username: userObj.username || "",
        profileImage: userObj.avatar?.url || "",
        bio: userObj.bio || "",
        socialLinks: {
          email: userObj.email || "",
        },
        firstName,
        lastName,
        graduationYear: userObj.education?.graduationYear || "",
        lccAdmin: Boolean(userObj.lccAdmin),
        connectedPlatforms: userObj.connectedPlatforms || [],
        leetcodeUsername,
        leetcodeVerified,
        codeforcesUsername,
      });
    } catch (error) {
      if (!isCurrent()) return;
      if (error.response?.status === 404) setNotFound(true);
      else toast.error(error.response?.data?.message || "Failed to fetch user data");
    }
  };

  useEffect(() => {
    if (!targetUsername || isAuthLoading) return;
    let current = true;
    const isCurrent = () => current;
    setNotFound(false);
    setSelected("all");

    // Saved stats show at once. LeetCode can take a while when many students
    // are syncing, so the page refreshes after the sync instead of waiting.
    async function loadStats() {
      const saved = fetchAllStats(statsUsername, isCurrent);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const today = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone }).format(new Date());
      const syncKey = `kompile:profile-auto-sync:${targetUsername.toLowerCase()}`;
      if (isOwner && readAutoSyncDay(syncKey) !== today) {
        setIsSyncing(true);
        try {
          const response = await syncAll({
            onlyIfDue: true,
            timeZone,
          });
          saveAutoSyncDay(syncKey, today);
          if (current && response.data?.failed) toast.error(response.message, { id: syncToastId });
          await saved;
          if (current && response.data?.attempted) await fetchAllStats(statsUsername, isCurrent, { quietly: true });
        } catch (error) {
          if (current) toast.error(error.response?.data?.message || "Automatic profile sync failed", { id: syncToastId });
        } finally {
          if (current) setIsSyncing(false);
        }
      }
    }

    fetchBasicInfo(targetUsername, isCurrent);
    getUserMilestones(targetUsername)
      .then((res) => { if (current) setMilestone(res.data); })
      .catch(() => { if (current) setMilestone(null); });
    loadStats();
    return () => { current = false; };
  }, [targetUsername, statsUsername, isOwner, isAuthLoading, ownVerified]);

  if (notFound) {
    return (
      <div role="alert" className="py-32 text-center text-foreground">
        <h1 className="mb-2 text-2xl font-bold">No student called “{targetUsername}”</h1>
        <p className="text-muted-foreground">Check the spelling of the username in the link.</p>
      </div>
    );
  }

  const linked = userData.leetcodeUsername || userData.codeforcesUsername;
  const hasData = selected === "all"
    ? allStats && (leetcodeData || codeforcesData)
    : selected === "leetcode" ? leetcodeData : codeforcesData;

  const hasPodWork = milestone && (milestone.scores || milestone.averages || milestone.next || milestone.practice || milestone.awards.length > 0);
  const shown = selected === "all"
    ? Object.keys(PLATFORMS).filter((platform) => userData[`${platform}Username`])
    : [selected];
  const statsTitle = shown.map((platform) => PLATFORMS[platform].name).join(" and ") || "LeetCode";

  // On a phone the stats are below the card, so bring them into view.
  const selectPlatform = (platform) => {
    setSelected(platform);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      statsRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="mx-auto flex w-full flex-col items-start gap-6 lg:flex-row">
      <ProfileSidebar
        userData={userData}
        milestone={milestone}
        isOwner={isOwner}
        isSignedIn={Boolean(user?.username)}
        selected={selected}
        onSelect={selectPlatform}
        isSyncing={isSyncing}
        onSync={handleSyncAll}
      />

      <div ref={statsRef} className="@container w-full min-w-0 flex-1 scroll-mt-20">
        {selected === "all" && hasPodWork && (
          <section aria-labelledby="pod-work" className="mb-10 border-b border-input pb-10">
            <h2 id="pod-work" className="mb-4 text-lg font-bold text-foreground">Milestones and pod work</h2>
            {milestone.scores && (
              <div className="mb-6 flex flex-col gap-6">
                <MilestoneScores key={targetUsername} milestones={milestone.scores.milestones} actual={milestone.actual} linked={isOwner} />
                <OaScores oa={milestone.scores.oa} linked={isOwner} />
              </div>
            )}
            {milestone.averages && <div className="mb-6"><MilestoneAverages key={targetUsername} milestones={milestone.averages} /></div>}
            <PodCards milestone={milestone} isOwner={isOwner} />
          </section>
        )}
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-foreground">{statsTitle}</h2>
          {selected !== "all" && (
            <button onClick={() => setSelected("all")} className="cursor-pointer text-sm font-semibold text-brand">
              Show all platforms
            </button>
          )}
        </div>
        {isStatsLoading || (isSyncing && !hasData) ? (
          <div role="status" aria-label="Loading stats" className="flex h-48 items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-t-2 border-brand" />
          </div>
        ) : (
          <>
            {isOwner && userData.leetcodeUsername && !userData.leetcodeVerified && selected !== "codeforces" && (
              <div className="mb-6">
                <LeetcodeVerifyCard handle={userData.leetcodeUsername} />
              </div>
            )}
            {hasData ? (
              <ProfileStats
                key={`${targetUsername}-${selected}`}
                view={buildView({
                  selected,
                  allStats,
                  profiles: { leetcode: leetcodeData, codeforces: codeforcesData },
                })}
              />
            ) : (
              <div className="panel py-16 text-center">
                <h2 className="mb-2 text-lg font-bold text-foreground">
                  {linked ? "No stats yet" : "No platforms linked"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {!isOwner && "Stats show up here once this student's accounts have synced."}
                  {isOwner && linked && "Use the sync button on your card to fetch them."}
                  {isOwner && !linked && (
                    <Link to="/user_data" className="font-semibold text-brand">Link LeetCode or Codeforces</Link>
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default Profile;
