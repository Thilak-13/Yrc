import { randomInt } from "node:crypto";

// No 0/O/1/I to avoid misreading codes shared over WhatsApp or read aloud.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateInviteCode(length = 8): string {
  let code = "";
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export function formatTeamCode(n: number): string {
  return `YRC27-${String(n).padStart(3, "0")}`;
}
