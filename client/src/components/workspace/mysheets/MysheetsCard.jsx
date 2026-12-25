import { Link } from "react-router-dom";

export default function MysheetsCard({ sheet }) {
  return (
    <Link
      to={`/workspace/sheets/${sheet.slug}`}
      className="panel flex min-h-40 min-w-0 flex-col gap-4 transition-colors hover:border-brand/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
    >
      <h2 className="break-words text-base font-semibold leading-snug text-foreground">
        {sheet.name}
      </h2>

      <div className="mt-auto">
        <p className="mb-3 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{sheet.solvedCount}</span> of {sheet.totalQuestions} solved
        </p>
        <div className="h-1 overflow-hidden rounded-full bg-accent" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${sheet.percentSolved}%` }} />
        </div>
      </div>
    </Link>
  );
}
