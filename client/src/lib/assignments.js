export const inSection = (assignments, section) => assignments.filter((a) => a.section === section);

// Solved and total for the required problems in a list of assignments.
export function tally(assignments, keep = () => true) {
  const problems = assignments.filter((a) => !a.optional).flatMap((a) => a.problems).filter(keep);
  return {
    done: problems.filter((p) => p.completed).length,
    verified: problems.filter((p) => p.verified).length,
    total: problems.length,
  };
}
