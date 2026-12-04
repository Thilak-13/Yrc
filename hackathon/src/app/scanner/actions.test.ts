import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), counts: vi.fn(), redeem: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.session } } }));
vi.mock("@/lib/scanner/redeem", () => ({ getScanCounts: mocks.counts, redeemPass: mocks.redeem }));
import { redeemScan, scanCounts } from "./actions";

beforeEach(() => vi.resetAllMocks());
describe("scanner authorization and synchronization", () => {
  it("reports expired access explicitly without returning counts or writing a scan", async () => {
    mocks.session.mockResolvedValue(null);
    expect(await scanCounts()).toBeNull();
    expect(await redeemScan({ token: "example", mode: "GATE_CHECKIN" })).toMatchObject({ status: "UNAUTHORIZED" });
    expect(mocks.counts).not.toHaveBeenCalled();
    expect(mocks.redeem).not.toHaveBeenCalled();
  });
  it("refuses participant access", async () => {
    mocks.session.mockResolvedValue({ user: { id: "participant", role: "PARTICIPANT" } });
    expect(await scanCounts()).toBeNull();
  });
  it("returns fresh server counts and binds redemption to the signed-in volunteer", async () => {
    mocks.session.mockResolvedValue({ user: { id: "volunteer", role: "VOLUNTEER" } });
    const counts = [{ mode: "GATE_CHECKIN", redeemed: 2, total: 10 }];
    mocks.counts.mockResolvedValue(counts);
    expect(await scanCounts()).toEqual(counts);
    mocks.redeem.mockResolvedValue({ ok: false, status: "INVALID_PASS", mode: "GATE_CHECKIN" });
    await redeemScan({ token: "example", mode: "GATE_CHECKIN" });
    expect(mocks.redeem).toHaveBeenCalledWith({ token: "example", mode: "GATE_CHECKIN", volunteerUserId: "volunteer" });
  });
});
