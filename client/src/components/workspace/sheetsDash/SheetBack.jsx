import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export default function SheetBack({ to, onClick, children }) {
  const className =
    "flex w-fit cursor-pointer items-center gap-2 rounded py-4 text-sm text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";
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
