import { describe, expect, it, vi } from "vitest";
import { withScannerTimeout } from "./connection";

describe("scanner connection", () => {
  it("returns server confirmation and preserves server errors", async () => {
    await expect(withScannerTimeout(Promise.resolve("confirmed"))).resolves.toBe("confirmed");
    await expect(withScannerTimeout(Promise.reject(new Error("disconnected")))).rejects.toThrow("disconnected");
  });
  it("times out without reporting or replaying a late write", async () => {
    vi.useFakeTimers();
    try {
      let complete!: (value: string) => void;
      const request = new Promise<string>((resolve) => { complete = resolve; });
      const checked = expect(withScannerTimeout(request)).rejects.toThrow("timed out");
      await vi.advanceTimersByTimeAsync(15_000);
      await checked;
      complete("written later");
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});
