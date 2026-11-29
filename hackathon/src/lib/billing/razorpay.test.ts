import { describe, expect, it } from "vitest";
import { safeEqualHex, signForTests, verifyCheckoutSignature, verifyWebhookSignature } from "./razorpay";

describe("Razorpay signatures", () => {
  const secret = "test_secret";
  it("accepts a correct checkout signature and rejects tampering", () => {
    const sig = signForTests(secret, "order_123|pay_456");
    expect(verifyCheckoutSignature({ razorpayOrderId: "order_123", razorpayPaymentId: "pay_456", razorpaySignature: sig }, secret)).toBe(true);
    expect(verifyCheckoutSignature({ razorpayOrderId: "order_999", razorpayPaymentId: "pay_456", razorpaySignature: sig }, secret)).toBe(false);
    expect(verifyCheckoutSignature({ razorpayOrderId: "order_123", razorpayPaymentId: "pay_456", razorpaySignature: sig }, "")).toBe(false);
  });

  it("verifies webhook bodies byte-for-byte", () => {
    const body = JSON.stringify({ event: "payment.captured", amount: 118000 });
    const sig = signForTests(secret, body);
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(body.replace("118000", "1"), sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, "")).toBe(false);
  });

  it("compares safely when lengths differ", () => {
    expect(safeEqualHex("abcd", "abc")).toBe(false);
  });
});
