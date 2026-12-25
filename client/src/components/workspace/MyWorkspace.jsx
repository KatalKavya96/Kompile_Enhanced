import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";
import { getAllSheetsStats } from "../../api/sheets.api";
import { getAllCompanies } from "../../api/company.api";

import { useBookmarks } from "../hooks/useBookmarks";
import BookmarkList from "./BookmarkList";

function ProgressList({ title, to, items, loading }) {
  return (
    <section className="panel min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <h2 className="font-medium text-muted-foreground">{title}</h2>
        <Link to={to} className="text-brand hover:underline">See all</Link>
      </div>
      {loading && <div role="status" aria-label={`Loading ${title}`} className="h-40 animate-pulse rounded-lg bg-foreground/5" />}
      {!loading && !items.length && <p className="py-3 text-sm text-subtle-foreground">Nothing here yet.</p>}
      <ul>
        {items.map((item) => (
          <li key={item._id || item.slug}>
            <Link to={`${to}/${item.slug}`} className="group flex items-center justify-between gap-4 py-3 text-sm">
              <span className="truncate font-medium group-hover:text-brand">{item.name || item.heading}</span>
              <span className="shrink-0 text-muted-foreground">{item.solvedCount ?? 0} / {item.totalQuestions ?? 0}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function MyWorkspace() {
  const [sheets, setSheets] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  const bookmarkState = useBookmarks();
  const [statsVersion, setStatsVersion] = useState(0);

  function handleCompletionChange(sheetId, questionId, completed) {
    bookmarkState.updateCompletion(sheetId, questionId, completed);
    setStatsVersion((version) => version + 1);
  }
  const { bookmarks, loading: bookmarksLoading, error: bookmarksError } =
    bookmarkState;
  const bookmarkedCount = bookmarks.reduce(
    (count, sheet) => count + sheet.questions.length,
    0,
  );

  useEffect(() => {
    let active = true;

    const fetchAllData = async () => {
      try {
        const [sheetsRes, companiesRes] = await Promise.allSettled([
          getAllSheetsStats(),
          getAllCompanies(),
        ]);

        if (!active) return;

        if (sheetsRes.status === "fulfilled") {
          const rawSheets = sheetsRes.value?.data || sheetsRes.value || [];
          setSheets(Array.isArray(rawSheets) ? rawSheets : []);
        }

        if (companiesRes.status === "fulfilled") {
          const rawCompanies =
            companiesRes.value?.data?.companies ||
            companiesRes.value?.companies ||
            companiesRes.value?.data ||
            [];
          setCompanies(Array.isArray(rawCompanies) ? rawCompanies : []);
        }
      } catch (err) {
        console.error("Error fetching workspace stats:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchAllData();
    return () => { active = false; };
  }, [statsVersion]);

  // Calculate total questions solved across DSA sheets + company sheets
  const dsaSolved = sheets.reduce(
    (acc, sheet) => acc + (Number(sheet.solvedCount) || 0),
    0,
  );
  const companySolved = companies.reduce(
    (acc, company) => acc + (Number(company.solvedCount) || 0),
    0,
  );
  const totalSolved = dsaSolved + companySolved;

  const topCompanies = [...companies]
    .sort((a, b) => (b.solvedCount || 0) - (a.solvedCount || 0) || (b.totalQuestions || 0) - (a.totalQuestions || 0))
    .slice(0, 4);

  return (
    <>
      <dl className="flex flex-wrap gap-x-14 gap-y-5 pb-2">
        {[
          ["Questions solved", loading ? "…" : totalSolved],
          ["Bookmarked", bookmarksLoading ? "…" : bookmarksError ? "-" : bookmarkedCount],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-4xl font-bold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ProgressList title="Sheets" to="/workspace/sheets" items={sheets} loading={loading} />
        <ProgressList title="Companies" to="/workspace/company-kit" items={topCompanies} loading={loading} />
      </div>

      {bookmarkedCount > 0 && (
        <details className="group panel">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            Bookmarks
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
          </summary>
          <div className="mt-5 text-sm text-muted-foreground">
            <BookmarkList {...bookmarkState} onCompletionChange={handleCompletionChange} />
          </div>
        </details>
      )}
    </>
  );
}
