import { Link } from "react-router-dom";
import StudentName from "../../milestones/StudentName";

const messageClass = "flex h-64 items-center justify-center text-sm";

function Leaderboard({ data = [], valueLabel = "Score", loading = false, error = null }) {
  if (loading) return <p role="status" className={`${messageClass} animate-pulse text-subtle-foreground`}>Loading leaderboard…</p>;
  if (error) return <p role="alert" className={`${messageClass} text-destructive`}>{error}</p>;

  return (
    <table className="panel block overflow-x-auto p-0 text-sm">
      <thead className="sr-only">
        <tr><th>Rank</th><th>Student</th><th>{valueLabel}</th></tr>
      </thead>
      <tbody className="table w-full">
        {data.map((user) => (
          <tr key={user.userId} className="border-t border-border first:border-t-0 hover:bg-foreground/[0.03]">
            <td className={`w-20 px-6 py-4 font-semibold max-sm:w-12 max-sm:px-4 ${user.rank <= 3 ? "text-foreground" : "text-muted-foreground"}`}>
              {user.rank}
            </td>
            <td className="py-4 font-medium">
              <Link to={`/workspace/profile/${user.username}`} className="hover:text-brand">
                <StudentName name={user.username} level={user.milestone} admin={user.lccAdmin} />
              </Link>
            </td>
            <td className="whitespace-nowrap px-6 py-4 text-right font-semibold max-sm:px-4">
              {user.value.toLocaleString()} <span className="font-normal text-muted-foreground">{valueLabel.toLowerCase()}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default Leaderboard;
