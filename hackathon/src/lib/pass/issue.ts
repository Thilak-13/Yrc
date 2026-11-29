import QRCode from "qrcode";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { entitlements, teamMembers, teams, tracks } from "@/db/schema";
import { issuePassToken, passTokenHash } from "./token";

/** Display order for a participant's entitlements. */
export const ENTITLEMENT_ORDER = ["GATE_CHECKIN", "LUNCH", "DINNER", "MIDNIGHT_SNACK", "BREAKFAST", "BOARDING", "MERCH"] as const;
export type EntitlementType = (typeof ENTITLEMENT_ORDER)[number];

export type PassMember = {
  id: string;
  fullName: string;
  email: string;
  institution: string | null;
  dietaryPref: "VEG" | "NON_VEG" | "JAIN" | null;
  tshirtSize: string | null;
};

export type PassTeam = {
  name: string;
  teamCode: string;
  trackName: string;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  stageStatus: string;
};

export type PassEntitlement = { type: EntitlementType; redeemedAt: Date | null };

export type PassState =
  | { state: "NO_TEAM" }
  | { state: "UNPAID"; member: PassMember; team: PassTeam }
  | { state: "READY"; member: PassMember; team: PassTeam; token: string; shortCode: string; entitlements: PassEntitlement[] };

/** Human-typeable fallback for when a volunteer's camera can't read the QR code. */
export function passShortCode(teamCode: string, teamMemberId: string): string {
  return `${teamCode}-${teamMemberId.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

/**
 * The signed-in user's own pass. Looked up strictly by their user id, so nobody can obtain
 * another person's pass. Only paid teams get a token. Records the token's hash on the member's
 * entitlement rows (idempotent), so redemptions can be matched without storing the token itself.
 */
export async function getPassForUser(userId: string): Promise<PassState> {
  const [row] = await db
    .select({ member: teamMembers, team: teams, trackName: tracks.name })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .where(eq(teamMembers.userId, userId))
    .limit(1);
  if (!row) return { state: "NO_TEAM" };

  const member: PassMember = {
    id: row.member.id,
    fullName: row.member.fullName,
    email: row.member.email,
    institution: row.member.institution,
    dietaryPref: row.member.dietaryPref,
    tshirtSize: row.member.tshirtSize,
  };
  const team: PassTeam = {
    name: row.team.name,
    teamCode: row.team.teamCode,
    trackName: row.trackName,
    paymentStatus: row.team.paymentStatus,
    stageStatus: row.team.stageStatus,
  };
  if (team.paymentStatus !== "PAID") return { state: "UNPAID", member, team };

  const token = issuePassToken(member.id);
  await db
    .update(entitlements)
    .set({ qrTokenHash: passTokenHash(token) })
    .where(and(eq(entitlements.teamMemberId, member.id), isNull(entitlements.qrTokenHash)));

  const rows = await db
    .select({ type: entitlements.entitlementType, redeemedAt: entitlements.redeemedAt })
    .from(entitlements)
    .where(eq(entitlements.teamMemberId, member.id));
  const ents = rows
    .map((r) => ({ type: r.type as EntitlementType, redeemedAt: r.redeemedAt }))
    .sort((a, b) => ENTITLEMENT_ORDER.indexOf(a.type) - ENTITLEMENT_ORDER.indexOf(b.type));

  return { state: "READY", member, team, token, shortCode: passShortCode(team.teamCode, member.id), entitlements: ents };
}

/** QR code as an SVG string, generated on the server from our own token (safe to inline). */
export function passQrSvg(token: string): Promise<string> {
  return QRCode.toString(token, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
}
