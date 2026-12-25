export const inSection = (assignments, section) => assignments.filter((a) => a.section === section);

const requiredOnly = (assignments) => assignments.filter((a) => !a.optional);

// Solved and total for the problems in a list of assignments.
export function countProblems(assignments, keep = () => true) {
  const problems = assignments.flatMap((a) => a.problems).filter(keep);
  return {
    done: problems.filter((p) => p.completed).length,
    verified: problems.filter((p) => p.verified).length,
    total: problems.length,
  };
}

// The same, without the optional assignments.
export const tally = (assignments, keep) => countProblems(requiredOnly(assignments), keep);
