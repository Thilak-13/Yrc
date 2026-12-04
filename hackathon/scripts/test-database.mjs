// These suites drop schemas. Validate before Vitest imports any test modules.
export function assertTestDatabase(testUrl, appUrl) {
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required; use a disposable database ending in _test.");
  const target = new URL(testUrl);
  const database = decodeURIComponent(target.pathname.slice(1));
  if (!["postgres:", "postgresql:"].includes(target.protocol) || !/^[a-zA-Z0-9_]+_test$/.test(database)) {
    throw new Error("Integration tests require a PostgreSQL database ending in _test.");
  }
  if (appUrl) {
    const app = new URL(appUrl);
    if (decodeURIComponent(app.pathname) === decodeURIComponent(target.pathname)) {
      throw new Error("TEST_DATABASE_URL must not name the configured application database.");
    }
  }
}
