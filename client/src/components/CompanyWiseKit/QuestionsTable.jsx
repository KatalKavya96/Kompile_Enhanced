import React from "react";
import {
  Search,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "../../lib/utils";

export function QuestionsTable({
  data = [],
  onToggle,
  difficulty,
  onDifficultyChange,
  search,
  onSearchChange,
  sortBy,
  onSortChange,
  pagination,
  onPageChange,
}) {
  const getDifficultyColor = (d) => {
    switch (d) {
      case "Easy":
        return "text-success";
      case "Medium":
        return "text-warning";
      case "Hard":
        return "text-destructive";
      default:
        return "text-subtle-foreground";
    }
  };

  const popularity = (freq) => {
    const f = parseFloat(freq);
    return f > 80 ? "Very high" : f > 60 ? "High" : f > 40 ? "Medium" : "Low";
  };

  return (
    <div className="space-y-6">
      {/* Filters bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle-foreground group-focus-within:text-brand transition-colors" />
            <input
              type="text"
              placeholder="Search"
              aria-label="Search questions by title"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="bg-card border border-transparent rounded-lg py-2.5 pl-10 pr-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 w-64"
            />
          </div>

          <select
            aria-label="Difficulty"
            value={difficulty}
            onChange={(e) => onDifficultyChange(e.target.value)}
            className="bg-card border border-transparent rounded-lg py-2.5 px-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 appearance-none cursor-pointer"
          >
            <option value="">Any difficulty</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="bg-card border border-transparent rounded-lg py-2.5 px-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 appearance-none cursor-pointer"
          >
            <option value="frequency">Most asked</option>
            <option value="acceptanceRate">Easiest to pass</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-subtle-foreground text-sm">
          <span>
            {pagination?.totalMatched ?? data.length} questions
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="panel p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="px-6 py-4 text-xs font-medium text-subtle-foreground">
                  Question
                </th>
                <th className="px-6 py-4 text-xs font-medium text-subtle-foreground">
                  Difficulty
                </th>
                <th className="px-6 py-4 text-xs font-medium text-subtle-foreground">
                  Popularity
                </th>
                <th className="px-6 py-4 text-xs font-medium text-subtle-foreground">
                  Topics
                </th>
                <th className="px-6 py-4 text-xs font-medium text-subtle-foreground text-right">
                  Done
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((q) => (
                  <tr
                    key={q._id}
                    className={cn(
                      "group transition-colors",
                      q.completed
                        ? "bg-success/[0.03]"
                        : "hover:bg-foreground/[0.02]",
                    )}
                  >
                    <td className="px-6 py-4">
                      <a
                        href={q.link || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "font-medium hover:text-brand transition-colors flex items-center gap-1.5",
                          q.completed ? "text-subtle-foreground line-through" : "text-foreground",
                        )}
                      >
                        {q.title}
                        <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </a>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={cn(
                          "text-sm",
                          getDifficultyColor(q.difficulty),
                        )}
                      >
                        {q.difficulty}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="whitespace-nowrap text-sm text-muted-foreground">{popularity(q.frequency)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-muted-foreground">{(q.topics ?? []).slice(0, 3).join(", ")}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => onToggle?.(q._id)}
                        className={cn(
                          "p-1.5 rounded-lg transition-all",
                          q.completed
                            ? "text-success bg-success/10 hover:bg-success/20"
                            : "text-subtle-foreground hover:text-success hover:bg-success/10",
                        )}
                        title={q.completed ? "Mark as incomplete" : "Mark as complete"}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="p-6 border-t border-border flex items-center justify-center gap-4">
            <button
              aria-label="Previous page"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange((p) => p - 1)}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:border-input disabled:opacity-30 transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-muted-foreground">
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <button
              aria-label="Next page"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange((p) => p + 1)}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:border-input disabled:opacity-30 transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
