import { useState } from "react";
import { ChevronDown } from "lucide-react";
import Card from "./Card.jsx";

const FIRST = 10;

export default function TopicsCard({ topics }) {
  const [open, setOpen] = useState(false);
  const top = topics[0]?.count || 1;
  return (
    <Card title="DSA topic analysis">
      {!topics.length && <p className="text-sm text-subtle-foreground">No topics yet.</p>}
      <ul className="flex flex-col gap-2 text-sm">
        {(open ? topics : topics.slice(0, FIRST)).map(({ topic, count }) => (
          <li key={topic} className="flex items-center gap-3">
            <span className="w-42 shrink-0 truncate text-right text-muted-foreground max-sm:w-24" title={topic}>{topic}</span>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="h-5 rounded-r bg-primary" style={{ width: `${(count / top) * 85}%` }} />
              <span className="font-bold">{count}</span>
            </span>
          </li>
        ))}
      </ul>
      {topics.length > FIRST && (
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mx-auto mt-4 flex cursor-pointer items-center gap-1 text-sm font-semibold text-brand"
        >
          {open ? "Show less" : `Show ${topics.length - FIRST} more`}
          <ChevronDown size={16} className={open ? "rotate-180" : ""} />
        </button>
      )}
    </Card>
  );
}
