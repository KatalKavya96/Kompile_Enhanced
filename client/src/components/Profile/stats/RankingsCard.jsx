import Card from "./Card.jsx";
import PlatformLogo from "./PlatformLogo.jsx";
import Rows from "./Rows.jsx";
import { PLATFORMS } from "./platforms.js";

export default function RankingsCard({ rankings }) {
  const rated = rankings.filter(({ rating }) => rating);
  return (
    <Card title="Contest rankings">
      {!rated.length && <p className="text-sm text-subtle-foreground">No rated contests yet.</p>}
      <div className="divide-y divide-border">
        {rated.map(({ key, rating, peak, title, facts }) => (
          <div key={key} className="py-6 first:pt-0 last:pb-0">
            <div className="flex items-center gap-3">
              <PlatformLogo platform={key} className="size-6" />
              <h3 className="min-w-0 flex-1 truncate text-sm font-medium">
                {PLATFORMS[key].name}
                {title && <span className="block text-xs font-normal text-brand">{title}</span>}
              </h3>
              <p className="text-right text-2xl font-bold">
                {rating}
                {peak && <span className="block text-xs font-normal text-subtle-foreground">best {peak}</span>}
              </p>
            </div>
            {facts.length > 0 && (
              <Rows className="mt-5" rows={facts.map(([label, value]) => ({ label, value }))} />
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
