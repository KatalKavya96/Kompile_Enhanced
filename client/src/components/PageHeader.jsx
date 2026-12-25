// The title row at the top of a page. Children (filters, buttons) go on the right.
export default function PageHeader({ title, text, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-2 text-foreground">
      <div className="min-w-0">
        <h1 className="break-words text-3xl font-extrabold tracking-tight max-sm:text-2xl">{title}</h1>
        {text && <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{text}</p>}
      </div>
      {children}
    </header>
  );
}
