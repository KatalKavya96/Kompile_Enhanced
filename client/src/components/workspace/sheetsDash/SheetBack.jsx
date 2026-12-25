import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export default function SheetBack({ to, onClick, children }) {
  const className =
    "mb-4 flex w-fit items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground/85 hover:border-brand/60 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";
  const content = (
    <>
      <ArrowLeft size={16} aria-hidden="true" />
      {children}
    </>
  );

  return to ? (
    <Link to={to} className={className}>{content}</Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>{content}</button>
  );
}
