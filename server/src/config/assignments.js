// Juspay prep assignments, from the "Juspay Prep Tracker - 2024 Batch" sheet.
// To add a session, add its problems to PROBLEMS and an entry to ASSIGNMENTS.
//
// A problem sits in exactly one assignment: the first session that covered it.
// When a session covers one from the OA Problem Set, move its key there. Ticks are
// stored by key, so moving a problem keeps them, but changing a live key loses them.
const LEETCODE = "https://leetcode.com/problems/";
const CODEFORCES = "https://codeforces.com/problemset/problem/";
const PORTAL = "https://my.newtonschool.co/assignment/question/";

const lc = (number, slug) => ({ label: `LeetCode ${number}`, url: `${LEETCODE}${slug}/` });
const cf = (contest, letter) => ({ label: `Codeforces ${contest}${letter}`, url: `${CODEFORCES}${contest}/${letter}` });

// Solved on LeetCode, so the app can confirm it from the student's account.
const onLeetcode = (number, slug, title, priority, difficulty, pattern) => ({
  key: `lc-${slug}`, platform: "leetcode", slug, title, priority, difficulty, pattern, link: lc(number, slug), practice: null,
});
// Solved on the Newton portal, which has no API: students tick these themselves.
const onPortal = (id, title, priority, difficulty, pattern, practice = null) => ({
  key: `nst-${id}`, platform: "portal", title, priority, difficulty, pattern, link: { label: "Newton portal", url: `${PORTAL}${id}` }, practice,
});

// "direct" was asked in a Juspay OA, "variation" is the same idea with a
// twist, "practice" builds the pattern.
const PROBLEMS = [
  onLeetcode(1615, "maximal-network-rank", "Maximal Network Rank", "practice", "medium", "Graphs"),
  onLeetcode(2187, "minimum-time-to-complete-trips", "Minimum Time to Complete Trips", "variation", "medium", "Binary search on the answer"),
  onLeetcode(2615, "sum-of-distances", "Sum of Distances", "variation", "medium", "Prefix sums"),
  onLeetcode(1448, "count-good-nodes-in-binary-tree", "Count Good Nodes in Binary Tree", "variation", "medium", "Tree DFS carrying state"),
  onLeetcode(2509, "cycle-length-queries-in-a-tree", "Cycle Length Queries in a Tree", "variation", "hard", "Tree path queries"),
  onLeetcode(2374, "node-with-highest-edge-score", "Node With Highest Edge Score", "direct", "medium", "One-exit graphs"),
  onLeetcode(2009, "minimum-number-of-operations-to-make-array-continuous", "Minimum Number of Operations to Make Array Continuous", "direct", "hard", "Sort + sliding window"),
  onLeetcode(2360, "longest-cycle-in-a-graph", "Longest Cycle in a Graph", "variation", "hard", "One-exit graphs"),
  onLeetcode(997, "find-the-town-judge", "Find the Town Judge", "practice", "easy", "Graphs"),
  onLeetcode(1413, "minimum-value-to-get-positive-step-by-step-sum", "Minimum Value to Get Positive Step by Step Sum", "variation", "easy", "Prefix sums"),
  onLeetcode(981, "time-based-key-value-store", "Time Based Key-Value Store", "practice", "medium", "Design + binary search"),
  onLeetcode(3409, "longest-subsequence-with-decreasing-adjacent-difference", "Longest Subsequence With Decreasing Adjacent Difference", "practice", "medium", "Dynamic programming"),
  onLeetcode(1603, "design-parking-system", "Design Parking System", "practice", "easy", "Implementation / design"),
  onLeetcode(643, "maximum-average-subarray-i", "Maximum Average Subarray I", "practice", "easy", "Sliding window (two pointers)"),
  onLeetcode(104, "maximum-depth-of-binary-tree", "Maximum Depth of Binary Tree", "practice", "easy", "Tree DFS (return up)"),
  onLeetcode(1376, "time-needed-to-inform-all-employees", "Time Needed to Inform All Employees", "variation", "medium", "Tree DFS carrying state"),
  onLeetcode(1443, "minimum-time-to-collect-all-apples-in-a-tree", "Minimum Time to Collect All Apples in a Tree", "practice", "medium", "Tree DFS (return up)"),
  onLeetcode(1838, "frequency-of-the-most-frequent-element", "Frequency of the Most Frequent Element", "variation", "medium", "Sort + sliding window"),
  onLeetcode(525, "contiguous-array", "Contiguous Array", "practice", "medium", "Prefix sums + hash map"),
  onLeetcode(834, "sum-of-distances-in-tree", "Sum of Distances in Tree", "practice", "hard", "Rerooting DP"),
  onLeetcode(974, "subarray-sums-divisible-by-k", "Subarray Sums Divisible by K", "practice", "medium", "Prefix sums with remainders"),
  onLeetcode(992, "subarrays-with-k-different-integers", "Subarrays with K Different Integers", "practice", "hard", "Window: at most K minus at most K-1"),

  onPortal("0alal6v84fqd", "UPI Payment Rush", "variation", "medium", "Binary search on the answer", lc(2187, "minimum-time-to-complete-trips")),
  onPortal("2bdh1d1wzgco", "Nearest Meeting Cell", "direct", "medium", "One-exit graphs", lc(2359, "find-closest-node-to-given-two-nodes")),
  onPortal("5ikt4srgirxy", "Building Distance Analysis", "direct", "medium", "Prefix sums", lc(2615, "sum-of-distances")),
  onPortal("aos61o5cl8xt", "Gridopolis Critical Blocks", "direct", "medium", "Grids", cf(1997, "B")),
  onPortal("d19evvbk42gd", "The Kingdom's Rebellion", "direct", "medium", "Trees", cf(1143, "C")),
  onPortal("980qbxlswlwo", "Parcel Count Maximization", "direct", "medium", "Sort + sliding window", cf(1928, "B")),
  onPortal("43auqaboid8h", "Power Distribution Network in Electrovia (Easy)", "direct", "medium", "Tree path queries"),
  onPortal("aievmp7typku", "Rune Transformation Power", "direct", "medium", "Strings, greedy", cf(1873, "G")),
  onPortal("wbjg613yszhx", "Power Distribution Network in Electrovia (Full, stretch)", "direct", "hard", "Euler tour + Fenwick tree", lc(3515, "shortest-path-in-a-weighted-tree")),
  onPortal("dh1yq26oysj9", "The Medieval Market", "direct", "medium", "Binary search on the answer", lc(1552, "magnetic-force-between-two-balls")),
  onPortal("e1tmn1rox082", "Maximum Good Subset in a Tree", "direct", "medium", "Tree DP"),
  onPortal("ixfamcp4mnvl", "Shortest Path Queries with Edge Updates", "direct", "hard", "Shortest paths (Dijkstra)", lc(743, "network-delay-time")),
  onPortal("9q60kmqfqffk", "Network Technician's Mission", "direct", "medium", "Tree DFS carrying state", cf(580, "C")),
  onPortal("iw6577y6lcog", "Maximum Weight Node", "direct", "easy", "One-exit graphs", lc(2374, "node-with-highest-edge-score")),
  onPortal("912s7ut5iwxu", "Data Server Storage Consolidation", "direct", "medium", "Sort + sliding window", lc(2009, "minimum-number-of-operations-to-make-array-continuous")),
  onPortal("sisfbk7o4adi", "Battery Game", "direct", "medium", "Game theory, parity"),
  onPortal("loczzlotl2ro", "Stable Signal Offsets", "direct", "medium", "Number theory (GCD)", cf(1295, "D")),
  onPortal("zfuk49ryu1rs", "Lexicographically Smallest Greater String", "direct", "medium", "Strings, greedy", cf(940, "C")),
  onPortal("p4nhb6k3ccpa", "Garden Irrigation Management", "direct", "medium", "Binary search on the answer"),
  onPortal("h4g13ar2c5ly", "Offline Cache Planning", "direct", "medium", "Dynamic programming (0/1 knapsack)", lc(416, "partition-equal-subset-sum")),
  onPortal("99xi46cwlm37", "Largest Sum Cycle", "direct", "medium", "One-exit graphs", lc(2360, "longest-cycle-in-a-graph")),
  onPortal("l96gkpiruwk4", "Smart City Traffic Toll System", "direct", "hard", "Tree path queries", cf(696, "A")),
  onPortal("8mjmrm74opr9", "Process Route Queries", "direct", "medium", "Tree path queries"),
  onPortal("o1s5coni66wn", "Live Query Ticketing System", "direct", "medium", "Implementation / design"),
  onPortal("ud4vh43mgcsq", "Locking the Tree of Space", "direct", "hard", "Implementation / design", lc(1993, "operations-on-tree")),
  onPortal("53tjso726pvm", "Sync Engine", "direct", "hard", "Implementation / design"),
];

const PROBLEM_BY_KEY = new Map(PROBLEMS.map((p) => [p.key, p]));
const PRIORITY_ORDER = ["direct", "variation", "practice"];

const DUE = "2027-01-05"; // the portal sets close and the Juspay drive starts

// The tabs on the Assignments page, in order. "juspay-oa" also has its own page,
// which lists its problems. A type with no assignments has no tab until it gets some.
export const ASSIGNMENT_TYPES = [
  { id: "dsa-space", label: "DSA Space" },
  { id: "practice-oa", label: "Practice OA" },
  { id: "juspay-oa", label: "Juspay OA" },
  { id: "contest", label: "Contests" },
  { id: "advanced", label: "Advanced" },
];

// `tracker` is what the tracker sheet calls the session. Its "Day 2" was the
// upsolve set for Mock OA 1, not a session, so DSA Space numbers fall behind
// the day numbers from there on.
// `section` is its type, one of ASSIGNMENT_TYPES; "dsa-space" if left out.
const ASSIGNMENTS = [
  { slug: "dsa-space-1", title: "DSA Space 1", tracker: "Day 1", date: "2026-12-11", problems: [
    "lc-maximal-network-rank", "lc-minimum-time-to-complete-trips", "lc-sum-of-distances", "lc-count-good-nodes-in-binary-tree", "lc-cycle-length-queries-in-a-tree",
  ] },
  { slug: "mock-oa-1", section: "juspay-oa", title: "Mock OA 1", tracker: "Mock OA 1 and the Day 2 upsolve set", date: "2026-12-12", problems: [
    "nst-0alal6v84fqd", "nst-2bdh1d1wzgco", "nst-5ikt4srgirxy",
    "lc-node-with-highest-edge-score", "lc-minimum-number-of-operations-to-make-array-continuous", "lc-longest-cycle-in-a-graph",
  ] },
  { slug: "dsa-space-2", title: "DSA Space 2", tracker: "Day 3", date: "2026-12-14", problems: [
    "lc-find-the-town-judge", "lc-minimum-value-to-get-positive-step-by-step-sum", "nst-aos61o5cl8xt", "nst-d19evvbk42gd",
  ] },
  { slug: "dsa-space-3", title: "DSA Space 3", tracker: "Day 4", date: "2026-12-16", problems: [
    "lc-time-based-key-value-store", "nst-980qbxlswlwo", "nst-43auqaboid8h", "nst-aievmp7typku", "lc-longest-subsequence-with-decreasing-adjacent-difference", "nst-wbjg613yszhx",
  ] },
  { slug: "dsa-space-4", title: "DSA Space 4", tracker: "Day 5", date: "2026-12-18", problems: [
    "lc-design-parking-system", "nst-dh1yq26oysj9",
  ] },
  { slug: "dsa-space-5", title: "DSA Space 5", tracker: "Day 6", date: "2026-12-22", problems: [
    "lc-maximum-average-subarray-i", "nst-e1tmn1rox082", "nst-ixfamcp4mnvl",
  ] },
  { slug: "dsa-space-6", title: "DSA Space 6", tracker: "Day 7", date: "2026-12-25", problems: [
    "lc-maximum-depth-of-binary-tree", "lc-time-needed-to-inform-all-employees", "nst-9q60kmqfqffk", "lc-minimum-time-to-collect-all-apples-in-a-tree", "lc-frequency-of-the-most-frequent-element", "lc-contiguous-array",
  ] },
  { slug: "juspay-oa-set", section: "juspay-oa", title: "Juspay OA Problem Set", tracker: "Portal problem sets", date: null, portalTotal: 21, problems: [
    "nst-iw6577y6lcog", "nst-912s7ut5iwxu", "nst-sisfbk7o4adi", "nst-loczzlotl2ro", "nst-zfuk49ryu1rs",
    "nst-p4nhb6k3ccpa", "nst-h4g13ar2c5ly", "nst-99xi46cwlm37", "nst-l96gkpiruwk4", "nst-8mjmrm74opr9",
  ] },
  { slug: "juspay-hackathon-set", section: "juspay-oa", title: "Juspay Hackathon Set", tracker: "Portal problem sets", date: null, problems: [
    "nst-o1s5coni66wn", "nst-ud4vh43mgcsq", "nst-53tjso726pvm",
  ] },
  { slug: "advanced", section: "advanced", title: "Advanced problems", tracker: "Advanced problems", date: null, optional: true, problems: [
    "lc-sum-of-distances-in-tree", "lc-subarray-sums-divisible-by-k", "lc-subarrays-with-k-different-integers",
  ] },
];

const homeOf = new Map();
for (const { title, section = "dsa-space", problems } of ASSIGNMENTS) {
  if (!ASSIGNMENT_TYPES.some((t) => t.id === section)) throw new Error(`${title} has an unknown section: ${section}`);
  for (const key of problems) {
    if (homeOf.has(key)) throw new Error(`${key} is in both ${homeOf.get(key)} and ${title}`);
    homeOf.set(key, title);
  }
}

// Several portal problems restate a LeetCode one. They stay separate problems,
// because each needs its own submission; this says where the LeetCode one is.
const titleByLink = new Map(PROBLEMS.map((p) => [p.link.url, homeOf.get(p.key)]));
const withPlace = (problem) =>
  problem.practice ? { ...problem, practice: { ...problem.practice, assignment: titleByLink.get(problem.practice.url) ?? null } } : problem;

// Problems asked in a real Juspay OA come first; the rest keep the sheet's order.
export const assignments = ASSIGNMENTS.map(({ optional = false, section = "dsa-space", portalTotal, problems, ...rest }) => ({
  ...rest,
  section,
  due: DUE,
  optional,
  note: portalTotal > problems.length
    ? `The portal set has ${portalTotal} problems. The other ${portalTotal - problems.length} are in the sessions that covered them, here or in Assignments.`
    : null,
  problems: problems
    .map((key) => {
      const problem = PROBLEM_BY_KEY.get(key);
      if (!problem) throw new Error(`Assignment ${rest.slug} lists an unknown problem: ${key}`);
      return withPlace(problem);
    })
    .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)),
}));

export const findProblem = (key) => PROBLEM_BY_KEY.get(key) ?? null;
// Every problem a student is asked to solve, without the optional ones.
export const requiredKeys = new Set(assignments.filter((a) => !a.optional).flatMap((a) => a.problems.map((p) => p.key)));
