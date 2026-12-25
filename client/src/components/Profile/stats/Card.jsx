export default function Card({ title, aside, className = "", children }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-muted-foreground">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
