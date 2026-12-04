import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), redis: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/db", () => ({ db: { execute: mocks.execute } }));
vi.mock("@/lib/valkey", () => ({ getValkey: mocks.redis }));
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });
describe("readiness", () => {
  it("requires seeded event data", async () => {
    mocks.execute.mockResolvedValue({ rows: [] });
    expect((await GET()).status).toBe(503);
  });
  it("checks queue availability in production without exposing errors", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mocks.execute.mockResolvedValue({ rows: [{ id: 1 }] });
    mocks.redis.mockReturnValue(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });
  it("returns fresh healthy status when required services respond", async () => {
    mocks.execute.mockResolvedValue({ rows: [{ id: 1 }] });
    mocks.redis.mockReturnValue({ ping: async () => "PONG" });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
