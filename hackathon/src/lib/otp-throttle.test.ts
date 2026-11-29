import { beforeEach, describe, expect, it } from "vitest";
import { allowOtpSendForEmail, OTP_SEND_WINDOW_SECONDS, OTP_SENDS_PER_EMAIL, resetOtpThrottleMemory } from "./otp-throttle";

// No VALKEY_URL in the test environment, so this exercises the in-memory path.
describe("per-email sign-in code limit", () => {
  beforeEach(() => resetOtpThrottleMemory());

  it(`allows ${OTP_SENDS_PER_EMAIL} codes per email per window, then refuses`, async () => {
    const t = 1_000_000;
    for (let i = 0; i < OTP_SENDS_PER_EMAIL; i++) expect(await allowOtpSendForEmail("a@college.in", t + i)).toBe(true);
    expect(await allowOtpSendForEmail("a@college.in", t + 10)).toBe(false);
  });

  it("treats addresses case-insensitively and counts each email separately", async () => {
    for (let i = 0; i < OTP_SENDS_PER_EMAIL; i++) await allowOtpSendForEmail("A@College.in ");
    expect(await allowOtpSendForEmail("a@college.in")).toBe(false);
    expect(await allowOtpSendForEmail("someone.else@college.in")).toBe(true);
  });

  it("resets after the window", async () => {
    const t = 5_000_000;
    for (let i = 0; i <= OTP_SENDS_PER_EMAIL; i++) await allowOtpSendForEmail("b@college.in", t);
    expect(await allowOtpSendForEmail("b@college.in", t)).toBe(false);
    expect(await allowOtpSendForEmail("b@college.in", t + OTP_SEND_WINDOW_SECONDS * 1000 + 1)).toBe(true);
  });
});
