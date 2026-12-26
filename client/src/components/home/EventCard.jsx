import { ArrowRight, CalendarClock } from "lucide-react";
import { Link } from "react-router-dom";
import { countdownTo, daysLeft } from "../../lib/contests";
import Countdown from "../Countdown";
import EventRing from "../EventRing";

const inIndia = (date, options) => new Date(date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...options });

function DateTile({ heldAt }) {
  return (
    <span className="event-tile flex size-14 shrink-0 flex-col items-center justify-center rounded-lg" data-undated={!heldAt}>
      {heldAt ? (
        <>
          <span className="text-xl font-extrabold leading-none">{inIndia(heldAt, { day: "numeric" })}</span>
          <span className="mt-1 text-xs font-bold leading-none">{inIndia(heldAt, { month: "short" })}</span>
        </>
      ) : <CalendarClock size={24} aria-hidden="true" />}
    </span>
  );
}

// Something with a date that students prepare for. The nearest one is `large`,
// with a countdown and a button. Without `to` it is only a picture of the card.
export default function EventCard({ event, large = false }) {
  const { tone, title, detail, heldAt, action, to } = event;
  const Body = to ? Link : "div";
  return (
    <EventRing tone={tone} moving={large}>
      <Body
        {...(to && { to })}
        className={`event-body group flex flex-wrap items-center gap-x-8 gap-y-4 px-7 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand ${large ? "py-6 max-sm:px-5 max-sm:py-5" : "py-3.5 max-sm:px-4"}`}
      >
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-4">
          <DateTile heldAt={heldAt} />
          <div className="min-w-0">
            <h2 className={`break-words font-bold leading-snug ${large ? "text-xl" : ""}`}>{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
          </div>
        </div>
        {large && <Countdown to={countdownTo(event)} name={title} />}
        {large && (
          <span className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground group-hover:bg-primary-hover">
            {action} <ArrowRight size={15} aria-hidden="true" />
          </span>
        )}
        {!large && heldAt && <p className="text-sm font-semibold max-sm:sr-only">{daysLeft(heldAt)}</p>}
      </Body>
    </EventRing>
  );
}
