import Card from "./Card.jsx";
import ActivityCard from "./ActivityCard.jsx";
import RatingCard from "./RatingCard.jsx";
import DistributionCard from "./DistributionCard.jsx";
import RankingsCard from "./RankingsCard.jsx";
import TopicsCard from "./TopicsCard.jsx";
import Rows from "./Rows.jsx";
import PlatformLogo from "./PlatformLogo.jsx";
import { PLATFORMS } from "./platforms.js";

function Total({ label, value }) {
  return (
    <Card className="flex flex-col items-center justify-center text-center">
      <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
      <p className="mt-2 text-4xl font-bold tracking-tight">{value ?? "-"}</p>
    </Card>
  );
}

// The columns follow the space this grid has, not the window, because the
// workspace menu beside it can be open or closed.
export default function ProfileStats({ view }) {
  const contests = view.contests.reduce((sum, { count }) => sum + count, 0);
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-6 @4xl:grid-cols-[1fr_1fr_3fr]">
        <Total label="Questions solved" value={view.questions} />
        <Total label="Active days" value={view.activeDays} />
        <ActivityCard heatmap={view.heatmap} className="col-span-2 @4xl:col-span-1" />
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <div className="mx-auto text-center">
              <h2 className="text-sm font-medium text-muted-foreground">Contests attended</h2>
              <p className="mt-2 text-4xl font-bold tracking-tight">{contests}</p>
            </div>
            <ul className="flex min-w-44 flex-1 flex-col gap-3.5 text-sm">
              {view.contests.map(({ key, count }) => (
                <li key={key} className="flex items-center gap-2.5">
                  <PlatformLogo platform={key} className="size-5" />
                  <span className="flex-1 text-muted-foreground">{PLATFORMS[key].name}</span>
                  <span className="font-semibold">{count}</span>
                </li>
              ))}
            </ul>
          </Card>
          <RatingCard ratings={view.ratings} />
          {view.badges.length > 0 && (
            <Card title="Awards" aside={<span className="text-sm font-bold">{view.badges.length}</span>}>
              <ul className="flex flex-wrap gap-4">
                {view.badges.map(({ id, name, icon }) => (
                  <li key={id || name} title={name}>
                    {icon
                      ? <img src={icon} alt={name} loading="lazy" className="size-16 object-contain" />
                      : <span className="flex size-16 items-center justify-center rounded-full bg-foreground/10 p-1 text-center text-[10px]">{name}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <TopicsCard topics={view.topics} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <DistributionCard distribution={view.distribution} />
          <RankingsCard rankings={view.rankings} />
          {view.languages.length > 0 && (
            <Card title="Languages">
              <Rows rows={view.languages.slice(0, 5).map(({ name, count }) => ({ label: name, value: count }))} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
