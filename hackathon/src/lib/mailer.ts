import nodemailer, { type Transporter } from "nodemailer";

type OtpType = "sign-in" | "email-verification" | "forget-password" | "change-email";

const SUBJECTS: Record<OtpType, string> = {
  "sign-in": "Your YRC Hackathon sign-in code",
  "email-verification": "Verify your YRC Hackathon email",
  "forget-password": "Reset your YRC Hackathon password",
  "change-email": "Confirm your new YRC Hackathon email",
};

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporter: Transporter | undefined;
let transporterKey = "";
function getTransporter() {
  const key = [process.env.SMTP_HOST, process.env.SMTP_PORT, process.env.SMTP_USER].join("|");
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      // Fail fast: a dead mail server must not hold a sign-in request for minutes.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    transporterKey = key;
  }
  return transporter;
}

export type SmtpHealth = { ok: boolean; mode: "smtp" | "dev-console" | "missing"; detail?: string; checkedAt: Date };

let healthCache: { health: SmtpHealth; until: number } | null = null;

function remember(health: SmtpHealth, now: number) {
  healthCache = { health, until: now + (health.ok ? 5 * 60_000 : 30_000) };
  return health;
}

/**
 * Can sign-in emails actually be sent? Better Auth reports success for a code request even
 * when the email fails (it only logs the error), so sign-in checks this *before* creating a
 * code, and the admin dashboard shows it. Cached: 5 min when healthy, 30 s after a failure.
 */
export async function smtpHealth(now = Date.now()): Promise<SmtpHealth> {
  if (!isSmtpConfigured()) {
    return process.env.NODE_ENV === "production"
      ? { ok: false, mode: "missing", detail: "SMTP isn't configured (SMTP_HOST, SMTP_USER, SMTP_PASS).", checkedAt: new Date(now) }
      : { ok: true, mode: "dev-console", detail: "Development: codes are printed to the server console.", checkedAt: new Date(now) };
  }
  if (healthCache && healthCache.until > now) return healthCache.health;
  try {
    await getTransporter().verify();
    return remember({ ok: true, mode: "smtp", checkedAt: new Date(now) }, now);
  } catch (e) {
    return remember({ ok: false, mode: "smtp", detail: `SMTP check failed: ${(e as Error).message}`, checkedAt: new Date(now) }, now);
  }
}

/** Test helper. */
export function resetSmtpHealthCache() {
  healthCache = null;
}

/** Sends through SMTP; a failure marks email as unhealthy so the next sign-ins are told at once. */
async function deliver(message: Parameters<Transporter["sendMail"]>[0]) {
  try {
    await getTransporter().sendMail(message);
  } catch (e) {
    remember({ ok: false, mode: "smtp", detail: `Sending failed: ${(e as Error).message}`, checkedAt: new Date() }, Date.now());
    throw e;
  }
}

export async function sendOtpEmail({ email, otp, type }: { email: string; otp: string; type: OtpType }) {
  const subject = SUBJECTS[type];

  if (!isSmtpConfigured()) {
    // Until SMTP credentials are added, development prints the code to the server console.
    // Production must never leak codes into logs, so it fails loudly instead.
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP is not configured; cannot send OTP email.");
    }
    console.info(`[dev-mailer] ${type} OTP for ${email}: ${otp}`);
    return;
  }

  await deliver({
    from: process.env.SMTP_FROM,
    to: email,
    subject,
    text: `Your 6-digit code is ${otp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
        <div style="height: 6px; background: linear-gradient(90deg,#8b0c1e,#6a0815,#ebd86e); border-radius: 3px;"></div>
        <h2 style="color:#6a0815;">${subject}</h2>
        <p>Enter this code on the YRC Hackathon 2027 portal to continue:</p>
        <p style="font-size: 32px; font-weight: 700; letter-spacing: 6px; margin: 24px 0;">${otp}</p>
        <p style="color: #666; font-size: 13px;">Valid for 5 minutes. If you didn't request this, ignore this email.</p>
        <p style="color: #999; font-size: 12px;">Hosted by Youth Red Cross, Easwari Engineering College.</p>
      </div>`,
  });
}

/** Generic transactional email. Without SMTP, development logs the subject instead of sending. */
export async function sendMail(msg: { to: string; subject: string; text: string; html: string }) {
  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured; cannot send email.");
    console.info(`[dev-mailer] email to ${msg.to}: ${msg.subject}`);
    return;
  }
  await deliver({ from: process.env.SMTP_FROM, ...msg });
}
