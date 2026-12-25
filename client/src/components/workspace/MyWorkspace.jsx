import React, { useEffect, useState } from "react";
import { ArrowUpRight, ChevronDown, Info, FileCode2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getAllSheetsStats } from "../../api/sheets.api";
import { getAllCompanies } from "../../api/company.api";

import { useBookmarks } from "../hooks/useBookmarks";
import BookmarkList from "./BookmarkList";

export default function MyWorkspace() {
  const navigate = useNavigate();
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

  // Combine items for the list
  // 1. All DSA Sheets
  const dsaItems = sheets.map((s) => ({
    id: `sheet-${s._id || s.slug}`,
    name: s.name || s.heading,
    solvedCount: s.solvedCount ?? 0,
    totalQuestions: s.totalQuestions ?? 0,
    route: `/workspace/sheets/${s.slug}`,
    type: "dsa",
  }));

  // 2. Company Sheets: show top companies (prioritize active/solved, then default popular ones)
  const sortedCompanies = [...companies].sort((a, b) => {
    if ((b.solvedCount || 0) !== (a.solvedCount || 0)) {
      return (b.solvedCount || 0) - (a.solvedCount || 0);
    }
    return (b.totalQuestions || 0) - (a.totalQuestions || 0);
  });

  const companyItems = sortedCompanies.slice(0, 4).map((c) => ({
    id: `company-${c._id || c.slug}`,
    name: c.name,
    solvedCount: c.solvedCount ?? 0,
    totalQuestions: c.totalQuestions ?? 0,
    route: `/workspace/company-kit/${c.slug}`,
    type: "company",
  }));

  const allItems = [...dsaItems, ...companyItems];

  return (
    <div className="bg-background border border-border rounded-2xl p-6 shadow-2xl relative shrink-0">
      {/* Header */}
      <div
        onClick={() => navigate("/workspace/sheets")}
        className="flex items-center gap-1.5 text-sm font-semibold text-foreground/85 hover:text-foreground cursor-pointer transition-colors w-fit mb-5 group"
      >
        <span>My Workspace</span>
        <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        {/* Questions Solved */}
        <div className="bg-card border border-border rounded-xl p-5 relative overflow-hidden">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-mono tracking-wider">
            <span>Questions Solved</span>
            <Info className="w-3.5 h-3.5 text-subtle-foreground cursor-pointer hover:text-foreground/85 transition-colors" />
          </div>
          <div className="mt-3">
            {loading ? (
              <div className="h-9 w-16 bg-foreground/10 rounded animate-pulse" />
            ) : (
              <span className="text-4xl font-bold font-mono text-foreground tracking-tight">
                {totalSolved}
              </span>
            )}
          </div>
        </div>

        {/* Bookmarked Questions */}
        <div className="bg-card border border-border rounded-xl p-5 relative overflow-hidden">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-mono tracking-wider">
            <span>Bookmarked Questions</span>
            <Info className="w-3.5 h-3.5 text-subtle-foreground cursor-pointer hover:text-foreground/85 transition-colors" />
          </div>
          <div className="mt-3">
            {bookmarksLoading ? (
              <div role="status" aria-label="Loading bookmark count" className="h-9 w-16 bg-foreground/10 rounded animate-pulse" />
            ) : bookmarksError ? (
              <span className="text-sm text-muted-foreground">Count unavailable</span>
            ) : (
              <span className="text-4xl font-bold font-mono text-foreground tracking-tight">
                {bookmarkedCount}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Sheets & Company List */}
      <div className="space-y-1">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-2.5 px-3 rounded-lg animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-4 h-4 bg-foreground/10 rounded" />
                <div className="h-4 w-40 bg-foreground/10 rounded" />
              </div>
              <div className="h-4 w-12 bg-foreground/10 rounded" />
            </div>
          ))
        ) : allItems.length === 0 ? (
          <div className="text-center py-6 text-subtle-foreground text-sm">
            No sheets found
          </div>
        ) : (
          allItems.map((item) => (
            <div
              key={item.id}
              onClick={() => item.route && navigate(item.route)}
              className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-foreground/[0.04] transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileCode2 className="w-4 h-4 text-muted-foreground group-hover:text-brand shrink-0 transition-colors" />
                <span className="text-sm font-medium text-foreground/85 group-hover:text-foreground truncate transition-colors">
                  {item.name}
                </span>
              </div>
              <span className="text-sm font-bold font-mono text-foreground shrink-0 ml-4">
                {item.solvedCount}/{item.totalQuestions}
              </span>
            </div>
          ))
        )}
      </div>

      <details className="group mt-5 rounded-xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-foreground hover:bg-foreground/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 [&::-webkit-details-marker]:hidden">
          Bookmarked Questions
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
          <BookmarkList {...bookmarkState} onCompletionChange={handleCompletionChange} />
        </div>
      </details>
    </div>
  );
}
