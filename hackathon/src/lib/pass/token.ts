import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Participant pass token, encoded in the QR code on /dashboard/pass.
 *
 *   YRC1.<memberId without dashes, 32 hex>.<signature, base64url, 22 chars>
 *
 * signature = first 16 bytes of HMAC-SHA256(QR_SIGNING_SECRET, "YRC1.<memberId>")
 *
 * Deterministic per member (the page can always re-show it) and unforgeable without the
 * secret. The database stores only sha256(token) in entitlements.qr_token_hash, so a leaked
 * row can't be turned back into a working pass.
 */

const PREFIX = "YRC1";

function secret(): string {
  const s = process.env.QR_SIGNING_SECRET;
  if (!s || s.length < 32) throw new Error("QR_SIGNING_SECRET must be set (at least 32 characters).");
  return s;
}

const compact = (uuid: string) => uuid.replaceAll("-", "").toLowerCase();
const expand = (hex: string) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

function sign(memberHex: string, key: string): string {
  return createHmac("sha256", key).update(`${PREFIX}.${memberHex}`).digest().subarray(0, 16).toString("base64url");
}

export function issuePassToken(teamMemberId: string, key = secret()): string {
  const hex = compact(teamMemberId);
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new Error("teamMemberId must be a UUID");
  return `${PREFIX}.${hex}.${sign(hex, key)}`;
}

/** Returns the team member id if the token is authentic, otherwise null. Never throws on bad input. */
export function verifyPassToken(token: string, key = secret()): string | null {
  const parts = (token ?? "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX || !/^[0-9a-f]{32}$/.test(parts[1])) return null;
  const expected = Buffer.from(sign(parts[1], key));
  const got = Buffer.from(parts[2]);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  return expand(parts[1]);
}

/** What entitlements.qr_token_hash stores. */
export function passTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
