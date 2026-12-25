import { defineConfig } from "vitest/config";

// npm run test:release. Kept out of `npm test` because it installs and builds
// the whole site and needs Chrome.
export default defineConfig({
  test: {
    include: ["tests/release/**/*.test.js"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 300_000,
  },
});
