import { afterEach, describe, expect, it, vi } from "vitest";
import { paymentsMode, razorpay, safeEqualHex, signForTests, verifyCheckoutSignature, verifyWebhookSignature } from "./razorpay";

afterEach(() => vi.unstubAllEnvs());
describe("beta payment guard", () => {
  it("rejects live and missing keys, including direct client creation", () => {
    vi.stubEnv("NEXT_PUBLIC_BETA_MODE", "true");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "test-secret");
    for (const key of ["rzp_live_example", ""]) {
      vi.stubEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID", key);
      expect(paymentsMode()).toBe("disabled");
      expect(() => razorpay()).toThrow(/unavailable/);
    }
    vi.stubEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID", "rzp_test_example");
    expect(paymentsMode()).toBe("razorpay");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect(paymentsMode()).toBe("disabled");
  });
});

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
