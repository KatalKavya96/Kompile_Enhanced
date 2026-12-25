import Card from "./Card.jsx";
import ActivityCard from "./ActivityCard.jsx";
import RatingCard from "./RatingCard.jsx";
import DistributionCard from "./DistributionCard.jsx";
import RankingsCard from "./RankingsCard.jsx";
import TopicsCard from "./TopicsCard.jsx";
import PlatformLogo from "./PlatformLogo.jsx";
import { PLATFORMS } from "./platforms.js";

function Total({ label, value }) {
  return (
    <Card className="flex flex-col items-center justify-center text-center">
      <h2 className="text-base font-semibold text-muted-foreground">{label}</h2>
      <p className="mt-2 text-5xl font-extrabold tracking-tight max-sm:text-4xl">{value ?? "-"}</p>
    </Card>
  );
}

// The columns follow the space this grid has, not the window, because the
// workspace menu beside it can be open or closed.
export default function ProfileStats({ view }) {
  const contests = view.contests.reduce((sum, { count }) => sum + count, 0);
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-4 @4xl:grid-cols-[1fr_1fr_3fr]">
        <Total label="Questions solved" value={view.questions} />
        <Total label="Active days" value={view.activeDays} />
        <ActivityCard heatmap={view.heatmap} className="col-span-2 @4xl:col-span-1" />
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <div className="mx-auto text-center">
              <h2 className="text-base font-semibold text-muted-foreground">Contests attended</h2>
              <p className="mt-1 text-5xl font-extrabold tracking-tight">{contests}</p>
            </div>
            <ul className="flex min-w-44 flex-1 flex-col gap-2 text-sm">
              {view.contests.map(({ key, count }) => (
                <li key={key} className="flex items-center gap-2.5 rounded-lg bg-foreground/5 px-3 py-2">
                  <PlatformLogo platform={key} className="size-5" />
                  <span className="flex-1 font-medium">{PLATFORMS[key].name}</span>
                  <span className="font-bold">{count}</span>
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

        <div className="flex min-w-0 flex-col gap-4">
          <DistributionCard distribution={view.distribution} />
          <RankingsCard rankings={view.rankings} />
          {view.languages.length > 0 && (
            <Card title="Languages">
              <ul className="flex flex-col gap-2 text-sm">
                {view.languages.slice(0, 5).map(({ name, count }) => (
                  <li key={name} className="flex justify-between rounded-lg bg-foreground/5 px-3 py-1.5">
                    <span className="text-muted-foreground">{name}</span>
                    <span className="font-bold">{count}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
