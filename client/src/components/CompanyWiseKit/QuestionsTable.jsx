import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { DIFFICULTY } from "../../lib/assignments";
import QuestionCompletionCheckbox from "../workspace/sheetsDash/QuestionCompletionCheckbox";

const howOften = (frequency) => {
  const f = parseFloat(frequency);
  if (f > 80) return "Asked very often";
  if (f > 60) return "Asked often";
  return f > 40 ? "Asked sometimes" : "Asked rarely";
};

const field = "h-10 w-full rounded-lg border border-transparent bg-card text-sm text-foreground outline-none focus:border-brand";

function Select({ label, value, onChange, options }) {
  return (
    <span className="relative">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${field} cursor-pointer appearance-none pl-3.5 pr-9`}>
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
    </span>
  );
}

// The tick comes first, so it is on the screen at every width.
function Question({ question: q, onToggle }) {
  return (
    <li className="flex items-start gap-4 border-b border-border px-6 py-4 last:border-b-0 max-sm:px-5">
      <span className="pt-0.5">
        <QuestionCompletionCheckbox title={q.title} completed={q.completed} onToggle={() => onToggle(q._id)} />
      </span>
      <div className="grid min-w-0 flex-1 items-baseline gap-x-6 gap-y-1.5 md:grid-cols-[minmax(0,5fr)_4.5rem_9rem_minmax(0,4fr)]">
        <a
          href={q.link || "#"}
          target="_blank"
          rel="noopener noreferrer"
          className={`group w-fit break-words text-sm font-medium hover:text-brand ${q.completed ? "text-muted-foreground" : "text-foreground"}`}
        >
          {q.title}
          <ArrowUpRight className="ml-1.5 inline size-3.5 text-subtle-foreground group-hover:text-brand" aria-hidden="true" />
        </a>
        <p className="flex gap-3 text-xs md:contents md:text-sm">
          <span className={DIFFICULTY[q.difficulty?.toLowerCase()] ?? "text-muted-foreground"}>{q.difficulty}</span>
          <span className="text-muted-foreground">{howOften(q.frequency)}</span>
        </p>
        <span className="text-xs text-muted-foreground md:text-sm">{(q.topics ?? []).slice(0, 3).join(", ")}</span>
      </div>
    </li>
  );
}

// `loading` keeps the old list in place, dimmed, while a new one is fetched.
export function QuestionsTable({ data, loading, onToggle, difficulty, onDifficultyChange, search, onSearchChange, sortBy, onSortChange, pagination, onPageChange }) {
  const pageButton = "cursor-pointer rounded-lg p-2.5 text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-30";
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-72 max-sm:w-full">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search"
            aria-label="Search questions by title"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={`${field} pl-10 pr-3`}
          />
        </div>
        <div className="flex gap-3 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          <Select
            label="Difficulty"
            value={difficulty}
            onChange={onDifficultyChange}
            options={[["", "Any difficulty"], ["Easy", "Easy"], ["Medium", "Medium"], ["Hard", "Hard"]]}
          />
          <Select
            label="Sort by"
            value={sortBy}
            onChange={onSortChange}
            options={[["frequency", "Most asked"], ["acceptanceRate", "Easiest to pass"]]}
          />
        </div>
        <p role="status" className="ml-auto text-sm text-muted-foreground max-sm:ml-0">
          {pagination && `${pagination.totalMatched} ${pagination.totalMatched === 1 ? "question" : "questions"}`}
        </p>
      </div>

      {!pagination ? (
        <div role="status" aria-label="Loading questions" className="panel h-96 animate-pulse" />
      ) : (
        <div className={`panel p-0 transition-opacity max-sm:p-0 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {data.length ? (
            <ul>{data.map((q) => <Question key={q._id} question={q} onToggle={onToggle} />)}</ul>
          ) : (
            <p className="p-7 text-sm text-muted-foreground">No question matches. Try another word or difficulty.</p>
          )}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 border-t border-border p-4">
              <button type="button" aria-label="Previous page" disabled={loading || pagination.page <= 1} onClick={() => onPageChange((p) => p - 1)} className={pageButton}>
                <ChevronLeft className="size-4" />
              </button>
              <span className="text-sm text-muted-foreground">Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" aria-label="Next page" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPageChange((p) => p + 1)} className={pageButton}>
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
