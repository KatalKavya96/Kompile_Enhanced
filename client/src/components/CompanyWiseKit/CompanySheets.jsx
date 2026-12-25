import { useRef, useEffect, useState, useContext } from "react";
import { ChevronLeft, ChevronRight, List, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { getAllCompanies } from "../../api/company.api.js";
import { UserContext } from "../../context/UserContext.jsx";

// Shown to visitors who haven't signed in.
const GUEST_CARDS = [
  { _id: "g0", name: "Google", totalQuestions: 172 },
  { _id: "g1", name: "Amazon", totalQuestions: 145 },
  { _id: "g2", name: "Meta", totalQuestions: 100 },
  { _id: "g3", name: "Microsoft", totalQuestions: 47 },
  { _id: "g4", name: "Apple", totalQuestions: 258 },
  { _id: "g5", name: "Adobe", totalQuestions: 148 },
  { _id: "g6", name: "Netflix", totalQuestions: 29 },
  { _id: "g7", name: "Nvidia", totalQuestions: 136 },
];

function CompanyCard({ company, locked, className }) {
  return (
    <Link
      to={locked ? "/login" : `/workspace/company-kit/${company.slug}`}
      className={`panel flex flex-col text-left transition-colors hover:border-brand/60 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-foreground">{company.name}</h3>
        {locked && <Lock className="size-4 shrink-0 text-subtle-foreground" aria-label="Sign in to open" />}
        {!locked && company.logo && <img src={company.logo} alt="" className="size-6 shrink-0 object-contain" />}
      </div>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
        {company.description || `Practice top ${company.name} interview questions.`}
      </p>
      <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-xs font-medium text-subtle-foreground">
        <List className="size-4" aria-hidden="true" />
        {company.totalQuestions}+ questions
        {!locked && company.solvedCount > 0 && (
          <span className="ml-auto text-success">{company.percentSolved}% done</span>
        )}
      </div>
    </Link>
  );
}

// A grid of every company in the workspace, a sideways row on the landing page.
export function CompanySheets({ grid = false }) {
  const { user, isAuthLoading } = useContext(UserContext);
  const isLoggedIn = !!user?.email;
  const row = useRef(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isLoggedIn) {
      setLoading(false);
      return;
    }
    getAllCompanies()
      .then((res) => setCompanies(res.data?.companies ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [isLoggedIn, isAuthLoading]);

  const cardClass = grid ? "" : "w-[300px] shrink-0 snap-start";
  const cards = loading || isAuthLoading
    ? Array.from({ length: 6 }, (_, i) => <div key={i} className={`panel h-44 animate-pulse ${cardClass}`} />)
    : (isLoggedIn ? companies : GUEST_CARDS).map((company) => (
        <CompanyCard key={company._id} company={company} locked={!isLoggedIn} className={cardClass} />
      ));

  if (grid) {
    return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{cards}</div>;
  }

  const scroll = (distance) => row.current?.scrollBy({ left: distance, behavior: "smooth" });
  const arrow = "cursor-pointer rounded-lg border border-border bg-card p-2.5 text-muted-foreground hover:text-foreground";
  return (
    <div className="mx-auto mt-10 max-w-7xl px-6">
      {!isAuthLoading && !isLoggedIn && (
        <p className="mx-auto mb-8 flex w-fit items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-5 py-3 text-sm text-brand">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          <span><Link to="/login" className="font-semibold underline underline-offset-2">Sign in</Link> to open the company sheets.</span>
        </p>
      )}
      <div ref={row} className="flex snap-x gap-5 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>{cards}</div>
      <div className="mt-6 flex justify-center gap-3">
        <button onClick={() => scroll(-320)} aria-label="Previous companies" className={arrow}><ChevronLeft className="size-5" /></button>
        <button onClick={() => scroll(320)} aria-label="Next companies" className={arrow}><ChevronRight className="size-5" /></button>
      </div>
    </div>
  );
}
