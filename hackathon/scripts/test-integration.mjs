import { spawnSync } from "node:child_process";
import { assertTestDatabase } from "./test-database.mjs";

assertTestDatabase(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
const result = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run"], { stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
