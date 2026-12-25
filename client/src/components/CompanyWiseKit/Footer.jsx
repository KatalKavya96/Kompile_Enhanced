import { Link } from "react-router-dom";
import Logo from "../Logo";

const LINKS = [
  ["Milestones", "/workspace/milestones"],
  ["Profile", "/profile"],
  ["Company-wise kit", "/company"],
  ["Contests", "/events"],
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-12 md:flex-row md:items-start md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            DSA milestone tracking for Newton School&apos;s placement cell.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-muted-foreground">
          {LINKS.map(([label, to]) => (
            <Link key={to} to={to} className="transition-colors hover:text-foreground">{label}</Link>
          ))}
        </nav>
      </div>
      <p className="mx-auto max-w-7xl border-t border-border px-6 py-5 text-xs text-subtle-foreground">
        © {new Date().getFullYear()} LCC DSA. Built on{" "}
        <a href="https://github.com/sarthak-gupta229/Kompile" target="_blank" rel="noopener noreferrer" className="underline">
          Kompile
        </a>{" "}
        by Sarthak Gupta.
      </p>
    </footer>
  );
}
