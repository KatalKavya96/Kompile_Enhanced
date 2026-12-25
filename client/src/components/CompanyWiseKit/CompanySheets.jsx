import { useRef, useEffect, useState, useContext } from "react";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { getAllCompanies } from "../../api/company.api.js";
import { UserContext } from "../../context/UserContext.jsx";
import { companyLogo, companyName } from "../../lib/companies.js";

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

// White in both modes, because most logos are drawn for a white background.
function CompanyMark({ company }) {
  const logo = companyLogo(company);
  return (
    <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-white p-1.5" aria-hidden="true">
      {logo
        ? <img src={logo} alt="" className="size-full object-contain" />
        : <span className="text-xl font-bold text-[#16191d]">{companyName(company)[0]}</span>}
    </span>
  );
}

function CompanyCard({ company, locked, className }) {
  return (
    <Link
      to={locked ? "/login" : `/workspace/company-kit/${company.slug}`}
      className={`panel flex items-center gap-4 text-left transition-colors hover:border-brand/60 ${className}`}
    >
      <CompanyMark company={company} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-semibold text-foreground">{companyName(company)}</h3>
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          {company.totalQuestions} questions
          {!locked && company.solvedCount > 0 && (
            <span className="ml-auto text-success">{company.percentSolved}% done</span>
          )}
        </div>
      </div>
      {locked && <Lock className="size-4 shrink-0 text-subtle-foreground" aria-label="Sign in to open" />}
    </Link>
  );
}

function LogoNote({ className = "" }) {
  return (
    <p className={`text-xs text-subtle-foreground ${className}`}>
      Logos belong to their companies. Showing them here doesn&apos;t mean a partnership or a hiring tie-up.
    </p>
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
    ? Array.from({ length: 6 }, (_, i) => <div key={i} className={`panel h-24 animate-pulse ${cardClass}`} />)
    : (isLoggedIn ? companies : GUEST_CARDS).map((company) => (
        <CompanyCard key={company._id} company={company} locked={!isLoggedIn} className={cardClass} />
      ));

  if (grid) {
    return (
      <>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{cards}</div>
        <LogoNote />
      </>
    );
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
      <LogoNote className="mt-6 text-center" />
    </div>
  );
}
