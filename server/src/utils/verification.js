import crypto from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export const VERIFICATION_TTL_MS = 30 * 60 * 1000;

export function generateVerificationCode() {
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return `KOMPILE-${code}`;
}

// The code must appear as its own token, so "KOMPILE-ABCD1234X" does not
// count as "KOMPILE-ABCD1234".
export function textContainsCode(text, code) {
  if (typeof text !== "string" || !code) return false;
  return text.split(/[^A-Za-z0-9-]+/).includes(code);
}
