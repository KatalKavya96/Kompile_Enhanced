import { PLATFORMS } from "./platforms.js";

// Part of the LeetCode logo is white, so light mode flips it to black. The hue
// turn brings its orange back.
const LIGHT_MODE = "invert hue-rotate-180 dark:invert-0 dark:hue-rotate-0";

export default function PlatformLogo({ platform, className }) {
  return (
    <img
      src={PLATFORMS[platform].logo}
      alt=""
      className={`shrink-0 object-contain ${platform === "leetcode" ? LIGHT_MODE : ""} ${className}`}
    />
  );
}
