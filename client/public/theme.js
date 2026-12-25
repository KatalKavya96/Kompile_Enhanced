// Runs before the page draws, so a visitor who chose light mode never sees a
// dark flash. Dark is the default. It is a file, not an inline script, because
// the server's content policy blocks inline scripts.
try {
  if (localStorage.getItem("theme") === "light") {
    document.documentElement.classList.remove("dark");
    document.querySelector('meta[name="theme-color"]').content = "#f6f7f9";
  }
  // The student's milestone theme (see src/lib/milestoneEffects.js).
  const level = localStorage.getItem("milestone-level");
  if (level) document.documentElement.dataset.milestone = level;
} catch {
  // Storage is blocked: stay on the default.
}
