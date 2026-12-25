import Card from "./Card.jsx";
import PlatformLogo from "./PlatformLogo.jsx";
import { PLATFORMS } from "./platforms.js";

export default function RankingsCard({ rankings }) {
  const rated = rankings.filter(({ rating }) => rating);
  return (
    <Card title="Contest rankings">
      {!rated.length && <p className="text-sm text-subtle-foreground">No rated contests yet.</p>}
      <div className="divide-y divide-border">
        {rated.map(({ key, rating, peak, title, facts }) => (
          <div key={key} className="py-5 first:pt-0 last:pb-0">
            <h3 className="mb-3 text-center text-sm font-semibold text-muted-foreground">{PLATFORMS[key].name}</h3>
            <div className="flex items-center justify-around gap-4 text-center">
              {title
                ? <p className="text-xl font-bold text-brand">{title}</p>
                : <PlatformLogo platform={key} className="size-10" />}
              <div>
                <p className="text-3xl font-bold">{rating}</p>
                {peak && <p className="text-xs text-muted-foreground">(max: {peak})</p>}
              </div>
            </div>
            {facts.length > 0 && (
              <dl className="mt-4 flex flex-col gap-2 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex justify-between rounded-lg bg-foreground/5 px-3 py-1.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-bold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
