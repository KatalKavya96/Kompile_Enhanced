import crypto from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export const VERIFICATION_TTL_MS = 30 * 60 * 1000;
export const SUBMISSION_TTL_MS = 10 * 60 * 1000;

export function generateVerificationCode() {
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return `LCCDSA-${code}`;
}

// The code must appear as its own token, so "LCCDSA-ABCD1234X" does not
// count as "LCCDSA-ABCD1234".
export function textContainsCode(text, code) {
  if (typeof text !== "string" || !code) return false;
  return text.split(/[^A-Za-z0-9-]+/).includes(code);
}

// Only the account's owner can submit from it, so any submission on the chosen
// problem counts, right or wrong, as long as it was made in time. LeetCode
// gives times in whole seconds.
export function hasProvingSubmission(submissions, { problem, startedAt, expiresAt }) {
  const from = Math.floor(startedAt.getTime() / 1000);
  const until = expiresAt.getTime() / 1000;
  return submissions.some(({ titleSlug, timestamp }) =>
    titleSlug === problem && Number(timestamp) >= from && Number(timestamp) <= until);
}
