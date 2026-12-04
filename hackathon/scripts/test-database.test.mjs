import { test } from "node:test";
import assert from "node:assert/strict";
import { assertTestDatabase } from "./test-database.mjs";

test("only a disposable PostgreSQL database may be destroyed", () => {
  assert.doesNotThrow(() => assertTestDatabase("postgresql://localhost/hackathon_test"));
  for (const url of [undefined, "postgresql://localhost/hackathon", "https://localhost/hackathon_test", "postgresql://localhost/%68ackathon"]) {
    assert.throws(() => assertTestDatabase(url));
  }
  assert.throws(() => assertTestDatabase("postgresql://test:pass@localhost/app_test", "postgres://app:other@127.0.0.1/app_test"));
});
