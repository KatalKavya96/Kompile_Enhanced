// Label and value pairs, one per line.
export default function Rows({ rows, className = "" }) {
  return (
    <dl className={`flex min-w-0 flex-1 flex-col gap-3 text-sm ${className}`}>
      {rows.map(({ label, value, color }) => (
        <div key={label} className="flex items-center gap-2.5">
          {color && <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: color }} />}
          <dt className="min-w-0 flex-1 truncate text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
