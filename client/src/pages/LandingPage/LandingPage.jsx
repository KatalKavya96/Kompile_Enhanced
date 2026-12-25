import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, BookOpenCheck, CalendarDays, Trophy } from "lucide-react";
import Navbar from "../../components/Navbar";
import { Footer } from "../../components/CompanyWiseKit/Footer";
import { CompanySheets } from "../../components/CompanyWiseKit/CompanySheets";
import { UserContext } from "../../context/UserContext.jsx";
import { getMilestoneLevels } from "../../api/milestones.api.js";
import MilestoneBadge from "../../components/milestones/MilestoneBadge";
import { milestoneColor } from "../../lib/milestoneColor";

const FEATURES = [
  { icon: Award, title: "Milestones", text: "See which level you are on and what the next one needs.", to: "/workspace/milestones" },
  { icon: BookOpenCheck, title: "Sheets", text: "Work through curated question sheets and tick off what you solve.", to: "/workspace/sheets" },
  { icon: Trophy, title: "Leaderboard", text: "Compare questions, ratings and milestones across the batch.", to: "/workspace/community" },
  { icon: CalendarDays, title: "Contests", text: "Find the next LeetCode, Codeforces and CodeChef contests in one place.", to: "/events" },
];

// The same picture in both modes; CSS shows the one that matches.
function Screenshot({ name, alt, eager }) {
  const cls = "w-full rounded-2xl border border-border shadow-xl";
  const loading = eager ? "eager" : "lazy";
  const src = (mode) => `/assets/landingPage/${name}-${mode}.webp`;
  return (
    <>
      <img src={src("dark")} alt={alt} width="1600" height="1000" loading={loading} className={`${cls} hidden dark:block`} />
      <img src={src("light")} alt={alt} width="1600" height="1000" loading={loading} className={`${cls} dark:hidden`} />
    </>
  );
}

// Reads the real rules, so this page is right when an admin changes them.
function MilestoneLadder() {
  const [levels, setLevels] = useState([]);

  useEffect(() => {
    let current = true;
    getMilestoneLevels()
      .then((res) => current && setLevels(res.data?.levels ?? []))
      .catch(() => {}); // The page still makes sense without this section.
    return () => { current = false; };
  }, []);

  if (!levels.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-6 py-16">
      <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Your path to placement</h2>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        Your LeetCode progress is checked for you. The pod confirms each level, and the badge stays yours.
      </p>
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {levels.map(({ level, name, criteria }) => (
          <li
            key={level}
            className="rounded-2xl border border-t-4 border-border bg-card p-5"
            style={{ borderTopColor: milestoneColor(level) }}
          >
            <MilestoneBadge level={level} label={name} size={112} className="mx-auto mb-4" />
            <h3 className="font-bold" style={{ color: milestoneColor(level) }}>{name}</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {criteria.length
                ? criteria.map((c) => <li key={c.label}>{c.label}</li>)
                : <li>Approved by an admin</li>}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function LandingPage() {
  const { user } = useContext(UserContext);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <Navbar />

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-16 pt-32 lg:grid-cols-[5fr_6fr]">
          <div>
            <h1 className="text-5xl font-extrabold leading-[1.08] tracking-tight max-sm:text-4xl xl:text-6xl">
              Get tracked for your <span className="text-brand">DSA Milestones</span> for placement
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">
              Link your LeetCode profile once. LCC DSA follows your progress, shows what the next
              milestone needs, and keeps the placement cell up to date.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                to={user?.email ? "/workspace/milestones" : "/login"}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                {user?.email ? "See my milestones" : "Get started"} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                to="/events"
                className="rounded-lg border border-input px-6 py-3 font-semibold transition-colors hover:bg-accent"
              >
                Upcoming contests
              </Link>
            </div>
          </div>
          <Screenshot name="milestones" alt="The Milestones page of a sample student" eager />
        </section>

        <MilestoneLadder />

        <section className="mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Everything in one place</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text, to }) => (
              <Link key={to} to={to} className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-brand">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{text}</p>
              </Link>
            ))}
          </div>
          <div className="mx-auto mt-12 max-w-5xl">
            <Screenshot name="profile" alt="The profile page of a sample student" />
          </div>
        </section>

        <section className="py-16 text-center">
          <h2 className="px-6 text-3xl font-extrabold tracking-tight md:text-4xl">Company-wise questions</h2>
          <p className="mt-3 px-6 text-lg text-muted-foreground">Practise what each company has asked before.</p>
          <CompanySheets show={false} />
        </section>
      </main>

      <Footer />
    </div>
  );
}
