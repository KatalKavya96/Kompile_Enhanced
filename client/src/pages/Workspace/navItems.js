import { Award, BookOpenCheck, Home, User, Users } from "lucide-react";
import { JUSPAY_PATH, driveIsOver } from "../../lib/juspay";

// The student menu. `match` keeps an entry lit on every page that belongs to it.
// Settings and Admin are apart from these, and so is Juspay OA until its day.
export const navItems = (username = "") => [
  { icon: Home, label: "Home", to: "/workspace", match: /^\/workspace\/?$/ },
  { icon: BookOpenCheck, label: "Practice", to: "/workspace/assignments", match: /^\/workspace\/(assignments|sheets|company-kit|resources|bookmarks)(\/|$)/ },
  { icon: Award, label: "Progress", to: "/workspace/milestones", match: /^\/workspace\/(milestones|scores)(\/|$)/ },
  { icon: Users, label: "Leaderboard", to: "/workspace/community", match: /^\/workspace\/community(\/|$)/ },
  { icon: User, label: "Profile", to: `/workspace/profile/${username}` },
];

export const isLit = ({ match, label, to }, pathname) =>
  (match ? match.test(pathname) : pathname === to)
  || (label === "Practice" && pathname === JUSPAY_PATH && driveIsOver());
