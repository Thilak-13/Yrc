/**
 * Contract between the volunteer scanner UI (src/app/scanner/*) and the redemption backend
 * (src/lib/scanner/redeem.ts + src/app/scanner/actions.ts). Both sides import these types.
 */

/** What the volunteer is scanning for. Each maps 1:1 to an entitlement type. */
export const SCAN_MODES = ["GATE_CHECKIN", "BREAKFAST", "LUNCH", "DINNER", "MIDNIGHT_SNACK", "BOARDING", "MERCH"] as const;
export type ScanMode = (typeof SCAN_MODES)[number];

export const SCAN_MODE_LABELS: Record<ScanMode, string> = {
  GATE_CHECKIN: "Gate check-in",
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  MIDNIGHT_SNACK: "Midnight snacks",
  BOARDING: "Rest area",
  MERCH: "T-shirt",
};

export type ScannedPerson = {
  fullName: string;
  teamCode: string;
  teamName: string;
  institution: string | null;
  dietaryPref: "VEG" | "NON_VEG" | "JAIN" | null;
  tshirtSize: string | null;
};

export type ScanResult =
  /** Redeemed now. */
  | { ok: true; status: "REDEEMED"; mode: ScanMode; person: ScannedPerson; redeemedAt: string }
  /** Already used — show when and by whom so the volunteer can resolve disputes. */
  | { ok: false; status: "ALREADY_REDEEMED"; mode: ScanMode; person: ScannedPerson; redeemedAt: string; redeemedByName: string | null }
  /** Valid pass, but this person didn't buy this add-on (or isn't checked in, for meals). */
  | { ok: false; status: "NOT_ENTITLED"; mode: ScanMode; person: ScannedPerson; message: string }
  /** Valid pass, but the team hasn't paid. */
  | { ok: false; status: "UNPAID"; mode: ScanMode; person: ScannedPerson }
  /** Forged, damaged or unknown QR code. */
  | { ok: false; status: "INVALID_PASS"; mode: ScanMode }
  /** The caller isn't a VOLUNTEER/ADMIN (or the session expired). */
  | { ok: false; status: "UNAUTHORIZED"; mode: ScanMode };

export type ScanCounts = { mode: ScanMode; redeemed: number; total: number };
