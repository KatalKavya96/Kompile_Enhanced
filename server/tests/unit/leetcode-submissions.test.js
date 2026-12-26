import { beforeEach, expect, it, vi } from "vitest";

process.env.LEETCODE_GAP_MS = "0";
process.env.LEETCODE_SHARE_MS = "10";
const post = vi.fn();
vi.mock("axios", () => ({ default: { create: () => ({ post: (...args) => post(...args) }) } }));
const { fetchLeetcodeSubmissions } = await import("../../src/services/leetcode.service.js");

// Answers like LeetCode: an unknown user is null, and the others still get theirs.
beforeEach(() => {
  post.mockReset();
  post.mockImplementation(async (_url, { variables }) => ({
    data: {
      data: Object.fromEntries(Object.entries(variables).flatMap(([key, name]) => {
        const i = key.slice(1);
        return [
          [`user${i}`, name === "nobody" ? null : { username: name.toUpperCase() }],
          [`list${i}`, name === "nobody" ? [] : [{ titleSlug: `by-${name}`, timestamp: "1" }]],
        ];
      })),
    },
  }));
});

it("asks LeetCode once for students who check together, and gives each their own answer", async () => {
  const names = Array.from({ length: 25 }, (_, i) => `s${i}`);
  const answers = await Promise.all([...names, "s0"].map(fetchLeetcodeSubmissions));
  expect(post).toHaveBeenCalledTimes(2); // at most 20 in one request
  names.forEach((name, i) => {
    expect(answers[i]).toEqual({ username: name.toUpperCase(), submissions: [{ titleSlug: `by-${name}`, timestamp: "1" }] });
  });
  await fetchLeetcodeSubmissions("s0");
  expect(post).toHaveBeenCalledTimes(3); // an old answer is never used again
});

it("doesn't let one wrong username spoil it for the others", async () => {
  const [wrong, right] = await Promise.allSettled(["nobody", "ann"].map(fetchLeetcodeSubmissions));
  expect(wrong.reason).toMatchObject({ statusCode: 404 });
  expect(right.value.username).toBe("ANN");
});

it("says LeetCode is unavailable when it is, and recovers", async () => {
  post.mockRejectedValueOnce(new Error("down"));
  await expect(fetchLeetcodeSubmissions("ann")).rejects.toMatchObject({ statusCode: 502 });
  await expect(fetchLeetcodeSubmissions("ann")).resolves.toMatchObject({ username: "ANN" });
});
