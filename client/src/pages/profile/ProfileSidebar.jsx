import { useState } from "react";
import { BadgeCheck, BarChart3, ChevronDown, ExternalLink, GraduationCap, MapPin, RefreshCw, UserCog } from "lucide-react";
import { Link } from "react-router-dom";
import LeaderboardRank from "../../components/Profile/LeaderboardRank";
import PlatformLogo from "../../components/Profile/stats/PlatformLogo.jsx";
import { PLATFORMS } from "../../components/Profile/stats/platforms.js";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import StudentName from "../../components/milestones/StudentName";
import { milestoneColor } from "../../lib/milestoneColor";

const getInitials = (nameOrUsername) => {
  const str = (nameOrUsername || "?").trim();
  const parts = str.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return str.slice(0, 2).toUpperCase();
  }
  return parts
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
};

function PlatformRow({ icon, name, isSelected, onSelect, children }) {
  return (
    <li className={`flex items-center gap-1 rounded-lg ${isSelected ? "bg-brand/10" : "hover:bg-foreground/5"}`}>
      <button
        onClick={onSelect}
        aria-pressed={isSelected}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2.5 py-2.5 text-left text-sm font-medium"
      >
        {icon}
        <span className="truncate">{name}</span>
      </button>
      {children}
    </li>
  );
}

function ProfileSidebar({ userData, milestone, isOwner, isSignedIn, selected, onSelect, isSyncing, onSync }) {
  const badge = milestone?.badge;
  const [imgError, setImgError] = useState(false);
  const [isListOpen, setIsListOpen] = useState(true);

  const showInitials =
    !userData.profileImage ||
    userData.profileImage.includes("placehold") ||
    imgError;

  const platforms = [
    { key: "leetcode", handle: userData.leetcodeUsername, verified: userData.leetcodeVerified },
    { key: "codeforces", handle: userData.codeforcesUsername },
  ].filter(({ handle }) => handle);

  return (
    <aside className="relative w-full shrink-0 divide-y divide-border rounded-xl border border-border bg-card px-5 text-foreground lg:w-[280px]">
      <div className="flex flex-col items-center py-6 text-center">
        {isOwner && (
          <div className="absolute inset-x-3 top-3 flex justify-between text-muted-foreground">
            <button
              onClick={onSync}
              disabled={isSyncing}
              title="Sync all profiles"
              aria-label="Sync all profiles"
              className="cursor-pointer rounded-lg p-2 hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw size={18} className={isSyncing ? "animate-spin text-brand" : ""} />
            </button>
            <Link to="/user_data" title="Edit profile" aria-label="Edit profile" className="rounded-lg p-2 hover:bg-foreground/10 hover:text-foreground">
              <UserCog size={18} />
            </Link>
          </div>
        )}
        <div className="ms-frame mb-3 shrink-0 rounded-full" data-level={badge?.level}>
          <div className="size-28 overflow-hidden rounded-full border-2 border-brand/30">
            {showInitials ? (
              <div className="flex h-full w-full select-none items-center justify-center bg-primary text-3xl font-extrabold text-primary-foreground">
                {getInitials(userData.name || userData.username)}
              </div>
            ) : (
              <img
                src={userData.profileImage}
                alt={userData.name}
                className="h-full w-full object-cover"
                onError={() => setImgError(true)}
              />
            )}
          </div>
        </div>
        {badge && <MilestoneBadge level={badge.level} label={badge.name} size={84} className="relative -mt-10 mb-1 drop-shadow-lg" />}
        <h1 className="flex max-w-full justify-center text-xl font-bold tracking-tight">
          <StudentName name={userData.name} level={badge?.level} badge={false} />
        </h1>
        {userData.username && <p className="max-w-full truncate text-sm font-medium text-brand">@{userData.username}</p>}
        {badge && (
          <p className="mt-1 text-sm font-semibold" style={{ color: milestoneColor(badge.level) }} title="Verified by the DSA pod">
            {badge.name}
          </p>
        )}
        {isOwner && milestone?.predicted > (milestone?.actual || 0) && (
          <p className="mt-1 text-xs text-subtle-foreground" title="Only you and admins can see this">
            Predicted: Milestone {milestone.predicted}
          </p>
        )}
      </div>

      {(userData.location || userData.university) && (
        <div className="flex flex-col gap-3 py-4 text-sm">
          {userData.location && (
            <p className="flex items-center gap-2.5">
              <MapPin size={17} className="shrink-0 text-muted-foreground" /> {userData.location}
            </p>
          )}
          {userData.university && (
            <p className="flex items-center gap-2.5">
              <GraduationCap size={17} className="shrink-0 text-muted-foreground" /> {userData.university}
            </p>
          )}
        </div>
      )}

      {userData.bio && (
        <div className="py-4 text-sm">
          <h2 className="mb-1.5 font-semibold text-muted-foreground">About</h2>
          <p className="break-words leading-relaxed">{userData.bio}</p>
        </div>
      )}

      <div className="py-4">
        <button
          onClick={() => setIsListOpen(!isListOpen)}
          aria-expanded={isListOpen}
          className="flex w-full cursor-pointer items-center justify-between text-sm font-semibold text-muted-foreground"
        >
          Problem solving stats
          <ChevronDown size={17} className={isListOpen ? "rotate-180" : ""} />
        </button>
        {isListOpen && (platforms.length ? (
          <ul className="-mx-2.5 mt-2 flex flex-col gap-0.5">
            <PlatformRow
              icon={<BarChart3 size={20} className="shrink-0 text-brand" />}
              name="All platforms"
              isSelected={selected === "all"}
              onSelect={() => onSelect("all")}
            />
            {platforms.map(({ key, handle, verified }) => (
              <PlatformRow
                key={key}
                icon={<PlatformLogo platform={key} className="size-5" />}
                name={PLATFORMS[key].name}
                isSelected={selected === key}
                onSelect={() => onSelect(key)}
              >
                {verified && (
                  <span title="Verified account" className="shrink-0 text-success">
                    <BadgeCheck size={17} aria-label="Verified account" />
                  </span>
                )}
                <a
                  href={PLATFORMS[key].url(handle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${handle} on ${PLATFORMS[key].name}`}
                  aria-label={`Open ${handle} on ${PLATFORMS[key].name}`}
                  className="shrink-0 rounded-lg p-2.5 text-muted-foreground hover:text-foreground"
                >
                  <ExternalLink size={16} />
                </a>
              </PlatformRow>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-subtle-foreground">No platforms connected</p>
        ))}
      </div>

      {isSignedIn && <LeaderboardRank showRank={isOwner} />}
    </aside>
  );
}

export default ProfileSidebar;
