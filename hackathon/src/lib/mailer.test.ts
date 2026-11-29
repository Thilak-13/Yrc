import { afterEach, describe, expect, it, vi } from "vitest";
import { sendOtpEmail } from "./mailer";

describe("sendOtpEmail without SMTP configured", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prints the code in development", async () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("NODE_ENV", "development");
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendOtpEmail({ email: "a@b.in", otp: "123456", type: "sign-in" });
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("123456"));
  });

  it("refuses to run in production rather than leak codes to logs", async () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(sendOtpEmail({ email: "a@b.in", otp: "123456", type: "sign-in" })).rejects.toThrow(/SMTP/);
  });
});
