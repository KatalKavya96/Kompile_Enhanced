import { ExternalLink } from "lucide-react";

// Opens a problem on the site it is solved on.
export default function OutLink({ link, title, strong }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${link.label} for ${title}`}
      className={`inline-flex items-center gap-1 rounded px-1 py-1 text-xs hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}
    >
      {link.label}
      {strong && <ExternalLink size={12} aria-hidden="true" />}
    </a>
  );
}
