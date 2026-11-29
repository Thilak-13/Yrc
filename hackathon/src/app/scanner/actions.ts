"use server";

// STUB — replaced by the redemption backend. Signatures are the contract the scanner UI uses.
import type { ScanCounts, ScanMode, ScanResult } from "@/lib/scanner/contract";

/** Verifies a scanned pass token and redeems `mode` for that person, atomically and at most once. */
export async function redeemScan(input: { token: string; mode: ScanMode }): Promise<ScanResult> {
  return { ok: false, status: "INVALID_PASS", mode: input.mode };
}

/** Live counts for the scanner header: how many of each entitlement have been redeemed. */
export async function scanCounts(): Promise<ScanCounts[]> {
  return [];
}
