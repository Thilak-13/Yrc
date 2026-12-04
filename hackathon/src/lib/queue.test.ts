import { afterEach, describe, expect, it, vi } from "vitest";
import { queueConnection } from "./queue";

describe("queue connection configuration", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("supports no service and the local default", () => {
    vi.stubEnv("VALKEY_URL", "");
    expect(queueConnection()).toBeNull();
    vi.stubEnv("VALKEY_URL", "redis://localhost");
    expect(queueConnection()).toMatchObject({ host: "localhost", port: 6379, db: 0 });
  });
  it("preserves TLS, database selection and escaped credentials", () => {
    vi.stubEnv("VALKEY_URL", "rediss://user%40host:pass%3Aword@cache.example.test:6380/3");
    expect(queueConnection()).toMatchObject({ host: "cache.example.test", port: 6380, db: 3, username: "user@host", password: "pass:word", tls: {}, maxRetriesPerRequest: null });
  });
  it.each(["http://localhost/0", "redis://localhost/-1", "redis://localhost/1.5", "redis://localhost/abc"])("rejects invalid connection %s", (url) => {
    vi.stubEnv("VALKEY_URL", url);
    expect(() => queueConnection()).toThrow("VALKEY_URL");
  });
});
