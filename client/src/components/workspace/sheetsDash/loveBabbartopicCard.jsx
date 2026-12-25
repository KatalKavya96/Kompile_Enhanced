import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function LoveBabbarTopicCard({
  topic,
  totalQuestions,
  route,
  completedQuestions,
  questions,
}) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (route)
      navigate(`/workspace/sheets/love-babbar-450/${route}`, {
        state: { questions },
      });
  };

  return (
    <div
      onClick={handleClick}
      className="panel flex cursor-pointer items-center justify-between gap-4 transition-colors hover:border-brand/60"
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <h2 className="text-lg font-bold text-foreground">{topic}</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Total Questions: {totalQuestions}
        </p>
      </div>

      <div className="flex flex-row gap-3 items-center">
        <p className="text-muted-foreground text-sm mt-1">
          {completedQuestions}/{totalQuestions}
        </p>
        <ChevronRight className="text-muted-foreground shrink-0" size={20} />
      </div>
    </div>
  );
}
//ending
