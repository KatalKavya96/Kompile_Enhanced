export default function Card({ title, aside, className = "", children }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {title && (
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
