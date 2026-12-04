import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialFinale } from "@/lib/finale/state";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), read: vi.fn(), save: vi.fn(), select: vi.fn() }));
vi.mock("@/lib/admin/require-admin", () => ({ currentAdmin: mocks.admin }));
vi.mock("@/lib/finale/store", () => ({ readFinale: mocks.read, saveFinale: mocks.save }));
vi.mock("@/db", () => ({ db: { select: mocks.select } }));
import { controlFinale, finaleCandidates } from "./actions";

describe("finale authorisation and concurrent controls", () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.admin.mockResolvedValue({ id: "admin" }); mocks.read.mockResolvedValue({ ...initialFinale, queue: ["YRC27-001"] }); mocks.save.mockResolvedValue(true); });
  it("refuses unauthorised reads and writes before accessing state", async () => {
    mocks.admin.mockResolvedValue(null);
    expect(await finaleCandidates()).toEqual([]);
    expect(await controlFinale({ command: "next", revision: 0 })).toMatchObject({ ok: false });
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.select).not.toHaveBeenCalled();
  });
  it("rejects malformed input and stale revisions", async () => {
    expect(await controlFinale({ command: "next", revision: -1 })).toMatchObject({ ok: false });
    expect(await controlFinale({ command: "next", revision: 3 })).toMatchObject({ ok: false });
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("reports a concurrent change without claiming success", async () => {
    mocks.save.mockResolvedValue(false);
    expect(await controlFinale({ command: "next", revision: 0 })).toMatchObject({ ok: false });
    expect(mocks.save).toHaveBeenCalledWith(0, expect.objectContaining({ revision: 1, current: 0 }));
  });
  it("reports an unavailable store and confirms successful changes", async () => {
    mocks.read.mockRejectedValueOnce(new Error("disconnected"));
    expect(await controlFinale({ command: "next", revision: 0 })).toMatchObject({ ok: false });
    expect(await controlFinale({ command: "next", revision: 0 })).toEqual({ ok: true });
  });
});
