import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ fulfil: vi.fn(), notify: vi.fn(), fail: vi.fn() }));
vi.mock("./checkout", () => ({ fulfilOrder: mocks.fulfil, markPaymentFailed: mocks.fail }));
vi.mock("@/lib/notifications", () => ({ queueReceiptEmail: mocks.notify }));
import { processRazorpayEvent } from "./process-event";

describe("payment notification recovery", () => {
  beforeEach(() => vi.resetAllMocks());
  it("retries notification scheduling after payment was committed but the queue failed", async () => {
    mocks.fulfil.mockResolvedValueOnce({ status: "fulfilled", orderId: "paid-order" }).mockResolvedValueOnce({ status: "already_paid", orderId: "paid-order" });
    mocks.notify.mockRejectedValueOnce(new Error("queue unavailable")).mockResolvedValueOnce(undefined);
    const event = { event: "payment.captured", razorpayOrderId: "order-1", razorpayPaymentId: "payment-1" };
    await expect(processRazorpayEvent(event)).rejects.toThrow("queue unavailable");
    await expect(processRazorpayEvent(event)).resolves.toBe("already_paid");
    expect(mocks.notify).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenLastCalledWith("paid-order");
  });
  it("never queues confirmation for unknown or incomplete payments", async () => {
    mocks.fulfil.mockResolvedValue({ status: "unknown_order" });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(processRazorpayEvent({ event: "order.paid", razorpayOrderId: "missing", razorpayPaymentId: "p" })).resolves.toBe("unknown_order");
    await expect(processRazorpayEvent({ event: "payment.captured", razorpayOrderId: "missing" })).rejects.toThrow("without a payment id");
    expect(mocks.notify).not.toHaveBeenCalled();
    warning.mockRestore();
  });
});
