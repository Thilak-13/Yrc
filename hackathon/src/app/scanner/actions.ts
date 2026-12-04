"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { normaliseRole } from "@/lib/roles";
import { SCAN_MODES, type ScanCounts, type ScanMode, type ScanResult } from "@/lib/scanner/contract";
import { getScanCounts, redeemPass } from "@/lib/scanner/redeem";

const scanInput = z.object({
  token: z.string().max(200),
  mode: z.enum(SCAN_MODES),
});

/** The signed-in volunteer/admin, or null for anyone else (including expired sessions). */
async function scannerUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const role = normaliseRole(session.user.role);
  return role === "VOLUNTEER" || role === "ADMIN" ? session.user : null;
}

/** Verifies a scanned pass token and redeems `mode` for that person, atomically and at most once. */
export async function redeemScan(input: { token: string; mode: ScanMode }): Promise<ScanResult> {
  const parsed = scanInput.safeParse(input);
  // An unrecognised mode can't be echoed back as a ScanMode, so report it against gate check-in.
  const mode: ScanMode = parsed.success
    ? parsed.data.mode
    : (SCAN_MODES as readonly string[]).includes(input?.mode)
      ? input.mode
      : "GATE_CHECKIN";

  const volunteer = await scannerUser();
  if (!volunteer) return { ok: false, status: "UNAUTHORIZED", mode };
  if (!parsed.success) return { ok: false, status: "INVALID_PASS", mode };

  return redeemPass({ token: parsed.data.token, mode: parsed.data.mode, volunteerUserId: volunteer.id });
}

/** Live counts for the scanner header: how many of each entitlement have been redeemed. */
export async function scanCounts(): Promise<ScanCounts[] | null> {
  if (!(await scannerUser())) return null;
  return getScanCounts();
}
