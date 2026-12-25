// The server stores one colour per level, but light and dark mode each need
// their own shade, so the shades live in index.css and are picked by level.
export const milestoneColor = (level) => `var(--milestone-${level}, var(--brand))`;
