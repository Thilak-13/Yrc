import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { assertTestDatabase } from "./scripts/test-database.mjs";

if (process.env.TEST_DATABASE_URL) assertTestDatabase(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node", fileParallelism: false },
});
