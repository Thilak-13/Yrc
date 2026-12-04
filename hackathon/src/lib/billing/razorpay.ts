import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { isLocalDemo } from "@/lib/demo";

/**
 * "razorpay"  – real (test or live) keys configured
 * "simulated" – no keys, NOT production: a dev-only simulator stands in so the flow can be tested
 * "disabled"  – no keys in production: checkout is unavailable
 */
export type PaymentsMode = "razorpay" | "simulated" | "disabled";

export function paymentsMode(): PaymentsMode {
  if (isLocalDemo()) return "simulated";
  if (process.env.NEXT_PUBLIC_BETA_MODE === "true") {
    return process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith("rzp_test_") && process.env.RAZORPAY_KEY_SECRET ? "razorpay" : "disabled";
  }
  if (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return "razorpay";
  return process.env.NODE_ENV === "production" ? "disabled" : "simulated";
}

let client: Razorpay | undefined;
export function razorpay(): Razorpay {
  if (paymentsMode() !== "razorpay") throw new Error("Razorpay checkout is unavailable for this configuration.");
  client ??= new Razorpay({ key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! });
  return client;
}

function hmacHex(secret: string, payload: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/** Constant-time comparison of a hex signature. */
export function safeEqualHex(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(receivedHex ?? "", "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checkout success signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(
  p: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
  secret = process.env.RAZORPAY_KEY_SECRET ?? "",
): boolean {
  if (!secret) return false;
  return safeEqualHex(hmacHex(secret, `${p.razorpayOrderId}|${p.razorpayPaymentId}`), p.razorpaySignature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? ""): boolean {
  if (!secret || !signature) return false;
  return safeEqualHex(hmacHex(secret, rawBody), signature);
}

export const signForTests = hmacHex;
