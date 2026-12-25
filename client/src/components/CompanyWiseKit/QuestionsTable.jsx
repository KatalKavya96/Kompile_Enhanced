import React from "react";
import {
  Search,
  Flame,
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
        return "bg-success/10 text-success border-success/20";
      case "Medium":
        return "bg-warning/10 text-warning border-warning/20";
      case "Hard":
        return "bg-destructive/10 text-destructive border-destructive/20";
      default:
        return "bg-gray-500/10 text-subtle-foreground border-input";
    }
  };

  const getPopularityBadge = (freq) => {
    const f = parseFloat(freq);
    if (f > 80)
      return { label: "VERY HOT", color: "text-destructive", bg: "bg-destructive/10" };
    if (f > 60)
      return { label: "HOT", color: "text-brand", bg: "bg-brand/10" };
    if (f > 40)
      return { label: "WARM", color: "text-warning", bg: "bg-warning/10" };
    return { label: "COLD", color: "text-brand", bg: "bg-brand/10" };
  };

  return (
    <div className="space-y-6">
      {/* Filters bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-background border border-border p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle-foreground group-focus-within:text-brand transition-colors" />
            <input
              type="text"
              placeholder="Search by title..."
              aria-label="Search questions by title"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="bg-muted border border-border rounded-xl py-2 pl-10 pr-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 w-64"
            />
          </div>

          <select
            aria-label="Difficulty"
            value={difficulty}
            onChange={(e) => onDifficultyChange(e.target.value)}
            className="bg-muted border border-border rounded-xl py-2 px-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 appearance-none cursor-pointer"
          >
            <option value="">All Difficulty</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="bg-muted border border-border rounded-xl py-2 px-4 text-sm text-foreground/85 outline-none focus:border-brand/50 transition-all duration-200 appearance-none cursor-pointer"
          >
            <option value="frequency">Sort: Frequency</option>
            <option value="acceptanceRate">Sort: Acceptance Rate</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-subtle-foreground text-sm">
          <span>
            Showing {data.length}
            {pagination ? ` of ${pagination.totalMatched}` : ""} questions
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden bg-background border border-border rounded-3xl shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-6 py-4 text-xs font-bold text-subtle-foreground uppercase tracking-wider">
                  Question
                </th>
                <th className="px-6 py-4 text-xs font-bold text-subtle-foreground uppercase tracking-wider">
                  Difficulty
                </th>
                <th className="px-6 py-4 text-xs font-bold text-subtle-foreground uppercase tracking-wider">
                  Popularity
                </th>
                <th className="px-6 py-4 text-xs font-bold text-subtle-foreground uppercase tracking-wider">
                  Topics
                </th>
                <th className="px-6 py-4 text-xs font-bold text-subtle-foreground uppercase tracking-wider text-right">
                  Done
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((q) => {
                const pop = getPopularityBadge(q.frequency);
                return (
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
                          "px-2.5 py-0.5 rounded-full text-[10px] font-black border tracking-wider",
                          getDifficultyColor(q.difficulty),
                        )}
                      >
                        {q.difficulty?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div
                        className={cn(
                          "flex items-center gap-1.5 px-2 py-1 rounded-lg w-fit",
                          pop.bg,
                        )}
                      >
                        <Flame className={cn("w-3.5 h-3.5", pop.color)} />
                        <span className={cn("text-[10px] font-bold", pop.color)}>
                          {pop.label}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(q.topics ?? []).slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-md bg-foreground/5 border border-border text-[10px] text-muted-foreground font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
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
                );
              })}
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
              className="p-2 rounded-lg bg-foreground/5 border border-border text-muted-foreground hover:text-foreground hover:border-input disabled:opacity-30 transition-all"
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
              className="p-2 rounded-lg bg-foreground/5 border border-border text-muted-foreground hover:text-foreground hover:border-input disabled:opacity-30 transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
