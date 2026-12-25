// The top score is what counts; the average is shown once there is more than
// one attempt.
export const eventScoreText = (c) => {
  if (c.current == null) return "No score yet";
  if (!(c.attempts > 1)) return `Best ${c.current}% (need ${c.target}%)`;
  return `Top ${c.current}% · Average ${c.average}% (${c.attempts} attempts, need ${c.target}%)`;
};
