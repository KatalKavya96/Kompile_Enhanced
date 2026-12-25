import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { getSystemChecks } from "../../api/admin.api.js";
import { card, errMsg } from "./ui.js";
import Empty from "./Empty.jsx";

const STATES = {
  true: { Icon: CircleCheck, tone: "text-success", label: "Ready" },
  false: { Icon: CircleAlert, tone: "text-warning", label: "Needs attention" },
  null: { Icon: Info, tone: "text-muted-foreground", label: "For your information" },
};

function Setup() {
  const [checks, setChecks] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getSystemChecks()
      .then((data) => setChecks(data.checks))
      .catch((e) => setError(errMsg(e, "Couldn't run the checks")));
  }, []);

  if (error) return <Empty>{error}</Empty>;
  if (!checks) return <Empty>Checking...</Empty>;
  return (
    <ul className={`${card} flex flex-col gap-4`}>
      {checks.map(({ name, ok, detail }) => {
        const { Icon, tone, label } = STATES[ok];
        return (
          <li key={name} className="flex gap-3">
            <Icon size={18} aria-label={label} className={`${tone} mt-0.5 shrink-0`} />
            <div className="min-w-0">
              <p className="font-medium">{name}</p>
              <p className="text-sm text-muted-foreground break-words">{detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default Setup;
