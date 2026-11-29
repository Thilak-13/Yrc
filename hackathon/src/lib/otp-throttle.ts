import { createHash } from "node:crypto";
import { getValkey } from "@/lib/valkey";

/**
 * Per-email limit on sign-in code emails. The per-IP limit has to stay generous because a
 * whole hostel or campus can share one public IP, so this is what stops someone flooding a
 * single inbox with codes. Counters live in Valkey (shared by every app instance) or, when
 * Valkey isn't configured, in this process's memory.
 */
export const OTP_SEND_WINDOW_SECONDS = 15 * 60;
export const OTP_SENDS_PER_EMAIL = 5;

const memory = new Map<string, { count: number; resetAt: number }>();

// Hashed so plain email addresses never sit in the cache.
const keyFor = (email: string) => `otp-send:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;

export async function allowOtpSendForEmail(email: string, now = Date.now()): Promise<boolean> {
  const key = keyFor(email);
  const valkey = getValkey();
  if (valkey) {
    // INCR + EXPIRE-on-create in one atomic step, so concurrent requests can't slip past.
    const count = Number(
      await valkey.eval(
        "local v = redis.call('INCR', KEYS[1]); if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return v",
        1,
        key,
        OTP_SEND_WINDOW_SECONDS,
      ),
    );
    return count <= OTP_SENDS_PER_EMAIL;
  }

  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + OTP_SEND_WINDOW_SECONDS * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= OTP_SENDS_PER_EMAIL;
}

/** Test helper: forget in-memory counters. */
export function resetOtpThrottleMemory() {
  memory.clear();
}
