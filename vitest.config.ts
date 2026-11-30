import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // The machine is in use while the tests run.
    maxWorkers: 2,
  },
});
