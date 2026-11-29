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

describe("smtpHealth (checked before any sign-in code is created)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reports missing SMTP in production, so sign-in can refuse instead of pretending", async () => {
    const { smtpHealth } = await import("./mailer");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "");
    expect(await smtpHealth()).toMatchObject({ ok: false, mode: "missing" });
  });

  it("is fine in development without SMTP (codes go to the console)", async () => {
    const { smtpHealth } = await import("./mailer");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    expect(await smtpHealth()).toMatchObject({ ok: true, mode: "dev-console" });
  });

  it("detects a configured but unreachable mail server, and caches the result briefly", async () => {
    const { resetSmtpHealthCache, smtpHealth } = await import("./mailer");
    resetSmtpHealthCache();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1"); // nothing listens here
    vi.stubEnv("SMTP_USER", "u");
    vi.stubEnv("SMTP_PASS", "p");
    const t = Date.now();
    const first = await smtpHealth(t);
    expect(first).toMatchObject({ ok: false, mode: "smtp" });
    expect(first.detail).toMatch(/SMTP check failed/);
    expect(await smtpHealth(t + 1000)).toBe(first); // cached for 30 s
    resetSmtpHealthCache();
  });
});
